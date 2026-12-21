"""A third, exploratory study. Does intermediate difficulty identify better-liked levels?

Creator-grouped validation on Brändle, Wu & Schulz's three published level tables.
No level files, artwork, names or individual ratings are emitted.
"""
from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
import numpy as np
from levels_fetch import DATA, verify


def stream(path, delim=",", encoding="utf-8"):
    with (DATA / path).open(encoding=encoding, errors="replace", newline="") as fh:
        yield from csv.DictReader(fh, delimiter=delim)


def clean():
    def group(author):
        return author.casefold().strip() or "<unknown>"
    puzzles = []
    for row in stream("robozzle_data.csv"):
        if row["Difficulty"] in {"?", ""}:
            continue
        n = int(row["Liked"]) - int(row["Disliked"])
        if n:
            puzzles.append((group(row["Author"]), float(row["Difficulty"]), int(row["Liked"])/n, n))
    assert len(puzzles)==7994 and sum(r[3] for r in puzzles)==376341
    yield "puzzle", puzzles
    racing = [(group(row["Author"]), float(row["Diff."]), int(row["Aw."]), 1)
              for row in stream("Trackmania.csv",";","latin-1")]
    assert len(racing)==138662 and sum(r[2] for r in racing)==614770
    yield "racing", racing
    best = {}
    for row in stream("course-meta.csv", "\t"):
        # Keep maximum attempts, then stars. Check all residual ties are harmless.
        key = row["id"]
        v = tuple(int(row[k]) for k in ("attempts","stars","players","clears"))
        if key not in best or v[:2]>best[key][:2]:
            best[key]=v
        elif v[:2]==best[key][:2]:
            assert v==best[key]
    plat = []
    attempts = stars = 0
    for row in stream("courses.csv","\t"):
        a,b,n,c = best.pop(row["id"])
        assert n>0 and 0<=c<=n and 0<=b<=n
        plat.append((group(row["maker"]),round(1-c/n,2),b/n,n))
        attempts += a
        stars += b
    assert not best and len(plat)==115032 and (attempts,stars)==(32665615,795313)
    yield "platform", plat


def split(author):
    return int(hashlib.sha256(author.encode("utf8")).hexdigest()[:8],16)%5


def analyze(data, name):
    author,x,y,n=zip(*data)
    x,y,n=np.array(x),np.array(y),np.array(n)
    folds=np.array([split(k) for k in author])
    creators=Counter(author)
    assert all(np.isfinite(x)) and all(np.isfinite(y))
    assert len(set(folds))==5
    predictions={k:np.zeros(len(x)) for k in ("intercept","linear","quadratic","bins")}
    coeff=[]
    for fold in range(5):
        t=folds!=fold
        assert not set(np.array(author)[t]).intersection(np.array(author)[~t])
        z=(x-x[t].mean())/x[t].std()
        for j,key in enumerate(("intercept","linear","quadratic")):
            X=np.vander(z,j+1,increasing=True)
            beta=np.linalg.lstsq(X[t],y[t],rcond=None)[0]
            predictions[key][~t]=X[~t]@beta
        coeff.append(float(beta[2]))
        # A less restrictive, fixed 20-bin sensitivity analysis over each known domain.
        low,high={"puzzle":(1,5),"platform":(0,1),"racing":(1,4)}[name]
        bins=np.minimum(19,((x-low)*20/(high-low)).astype(int))
        for j in np.unique(bins):
            mask=(bins==j)
            predictions["bins"][~t&mask]=y[t&mask].mean() if (t&mask).any() else y[t].mean()
    report=dict(n=len(x),creators=len(creators),missing_author=creators["<unknown>"],
                fold_sizes=np.bincount(folds).tolist(),mean=float(y.mean()),quadratic_coeff=coeff)
    for weighting,w in (("by_level",np.ones(len(x))),("by_creator",np.array([1/creators[c] for c in author]))):
        stats={}
        for key,p in predictions.items():
            err=(y-p)**2
            ratio=np.dot(w,err)/np.dot(w,(y-predictions["intercept"])**2)
            stats[key]=dict(reduction=float(1-ratio),mae=float(np.average(abs(y-p),weights=w)),
                            mse=float(np.average(err,weights=w)))
        report[weighting]=stats
    if name in ("puzzle","platform"):
        enough=n>=50
        report["at_least_50"]=dict(n=int(enough.sum()), quadratic_reduction=float(
            1-((y-predictions["quadratic"])[enough]**2).sum()/((y-predictions["intercept"])[enough]**2).sum()))
    return report


if __name__=="__main__":
    verify()
    out={}
    for name,data in clean():
        out[name]=r=analyze(data,name)
        print(name,r["n"],r["creators"],"grouped cross-validation")
        print("  reductions", {k:round(v["reduction"]*100,4) for k,v in r["by_level"].items()},
              "creator", round(r["by_creator"]["quadratic"]["reduction"]*100,4))
        print("  mean absolute errors", {k:round(v["mae"],5) for k,v in r["by_level"].items()},r.get("at_least_50"))
        print("  standardized quadratic terms",r["quadratic_coeff"])
    Path(__file__).with_name("level_results.json").write_text(json.dumps(out,indent=2,allow_nan=False)+"\n",newline="\n")
