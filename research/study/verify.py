"""Independent extraction and estimators for headline claims. No model downloads."""
import csv
import json
import math
from collections import Counter
from pathlib import Path
from statistics import mean, fmean
from itertools import combinations
import numpy as np
from fetch import check_files, DATA

ROOT = Path(__file__).resolve().parent
if not __debug__:
    raise RuntimeError("Keep assertions on.")
check_files()
ref = json.loads((ROOT / 'computed.json').read_text())
extra = json.loads((ROOT / 'exploratory.json').read_text())


def load(filename):
    return json.loads((DATA / filename).read_text(encoding="utf-8"))


def rows(filename):
    with (DATA / filename).open(encoding='utf8') as stream:
        yield from csv.DictReader(stream)


def near(p,q):
    assert math.isclose(p,q,abs_tol=2e-8), (p,q)


def check_boards():
    ratings, families, lang = load('post.json'),load('types.json'),load('llm.json')
    assert len(ratings)==41 and sum(map(len,ratings.values()))==798
    means = {g:fmean(arr) for g,arr in ratings.items()}
    size = load('games.json')
    llm = {g:[fmean(fmean(l[g]) for l in lang.values())] for g in means}
    sim = {k:{} for k in ['local','random','expert']}
    for key in sim:
        for row in rows(key+'.csv'):
            g = row['game_id']
            if g in means:
                a,b,c = map(float, (row['emd'],row['challenge'],row['len']))
                sim[key][g] = [a,b,c,c**2]
    features = dict(mean={g:[] for g in means}, **sim, language_pool=llm,
                    local_language={g:sim["local"][g]+llm[g] for g in means},
                    length={g:sim["local"][g][2:] for g in means},
                    area={g:[(size[g]["board-x"]*size[g]["board-y"])**j for j in (1,2)] for g in means})
    preds = {}
    for name, mapping in features.items():
        predictions = {}
        for family in set(families[g] for g in means):
            fit = [g for g in means if families[g]!=family]
            test = means.keys()-set(fit)
            scale = [(fmean(col),np.std(col)) for col in zip(*(mapping[g] for g in fit))]
            def features_at(g):
                return [1]+[(v-u)/s for v,(u,s) in zip(mapping[g],scale)]
            # Alternate solver: uncentered response, augmented least-squares problem via SVD.
            design = np.vstack(([features_at(g) for g in fit], np.eye(len(scale)+1)[1:]*math.sqrt(3)))
            y = np.array([means[g] for g in fit]+[0]*len(scale))
            params = np.linalg.lstsq(design,y,rcond=None)[0]
            predictions.update({g:min(100,max(0,features_at(g)@params)) for g in test})
        near(fmean(abs(predictions[g]-v) for g,v in means.items()),ref["board"]["after_play"][name]["mae"])
        preds[name] = predictions
    pairs = [(a,b) for a,b in combinations(means,2) if families[a]==families[b]]
    assert len(pairs)==83
    for gap in (0,5,10):
        decisions = []
        for a,b in pairs:
            p,q = [preds[k][a]-preds[k][b] for k in ('local','language_pool')]
            if p*q > 0 and min(abs(p),abs(q))>=gap:
                decisions.append((families[a], (means[a]-means[b])*p>0))
        checks = extra['consensus']['agree_'+str(gap)]
        assert len(decisions)==checks["retained"] and sum(hit for _,hit in decisions)==checks["correct"]
        near(fmean(fmean(int(ok) for f,ok in decisions if f==kind) for kind in set(k for k,_ in decisions)),checks["macro"])


def seconds(r):
    h,m,s = map(int,r['Timestamp'].split(' ')[1].split(':'))
    return 3600*h+60*m+s


def verify_trace():
    # Reconstruct windows in source event order. Verify the assembled features independently.
    from analyze import trace_data
    X,Y,S,_ = trace_data()
    key = lambda r:(r['SessionID'],r['Timestamp'])
    survey = {key(r): {r['Emotion1'],r['Emotion2']} for r in rows('surveys.csv')}
    assert len(survey)==747 and sum({'confusion','engagement'}<=v for v in survey.values())==97
    ev, buttons = list(rows("events.csv")), list(rows("clicks.csv"))
    ids = sorted(set(k for k,_ in survey))
    assert len(ids)==40 and len(list(rows("minipxi.csv")))==32
    x, y, groups = [], [], []
    for s in ids:
        records = sorted([r for r in ev if r["SessionID"]==s],key=seconds)
        taps = sorted([r for r in buttons if r["SessionID"]==s and r["ButtonIndex"] in {"1","2"}
                       and r["Action"]=="pressed"],key=seconds)
        ordinal=0
        start=0
        for r in records:
            if r["Type"] == "consent":
                start=begin=seconds(r)
            if r["Description"]=="Survey popped up.":
                stop = seconds(r)
                ordinal += 1
                points = [u for u in records if u["Type"] in {"interaction","plan"} and start<seconds(u)<stop]
                clicks = [u for u in taps if start<seconds(u)<stop]
                names = [u["Hit"] for u in clicks if u["Hit"]]
                fail = Counter((u["Utility"],u["Hit"]) for u in points if u["Result"]=="failure")
                x.append([ordinal,stop-begin,stop-start,len(clicks),len(set(names)),
                          sum(names[j]==names[j-1] for j in range(1,len(names))),sum(fail.values()),
                          sum(u["Result"]=="success" for u in points),sum(u["Type"]=="plan" for u in points),
                          max([0,*fail.values()]),sum(u["Utility"]=="examined" for u in points),
                          stop-(seconds(clicks[-1]) if clicks else start)])
            elif r["Description"]=="Survey submitted by user.":
                start=seconds(r)
                y.append(int("confusion" in survey[key(r)]))
                groups.append(s)
    assert np.array_equal(X,x) and np.array_equal(Y[:,0],y) and np.array_equal(groups,S)
    # Independent method: solve weighted pseudo-observations via least squares until fixed point.
    def estimate(terms):
        errors, priorities = [], []
        for s in ids:
            i = S!=s
            z = np.log1p(X[:, :terms])
            z = ((z-z[i].mean(0))/np.maximum(1e-6,z[i].std(0))).clip(-6,6)
            design = np.insert(z,0,1,axis=1)
            counts=Counter(S[i])
            weights=np.array([747/40/counts[g] for g in S[i]])
            B=np.zeros(terms+1)
            for _ in range(25):
                fitted=design[i]@B
                prob=1/(1+np.exp(-fitted))
                var=prob*(1-prob)
                r=np.sqrt(weights*var)
                response=(fitted+(Y[i,0]-prob)/var)*r
                B=np.linalg.lstsq(np.vstack([design[i]*r[:,None],np.eye(terms+1)[1:]*np.sqrt(20)]),
                                  np.r_[response,np.zeros(terms)],rcond=None)[0]
            p=1/(1+np.exp(-design[~i]@B))
            target=Y[~i,0]
            errors.append(np.mean((p-target)**2))
            priorities.append(fmean(target[np.argsort(-p)[:math.ceil(len(p)/4)]]))
        return fmean(errors),fmean(priorities)
    for k,terms in (("prevalence",0),("clock",3),("combined",12)):
        loss,priority=estimate(terms)
        near(loss,ref["trace"]["confusion"][k]["brier"])
        if terms:
            near(priority,ref["trace"]["confusion"][k]["top_rate"])


if __name__=="__main__":
    check_boards()
    verify_trace()
    print("Verified primary board errors, consensus counts, survey windows, confusion Brier and prioritization.")
