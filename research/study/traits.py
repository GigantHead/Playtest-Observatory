"""Explicit preference profiles from Tondello et al. No personal records are saved."""
import csv
import hashlib
import io
import json
from pathlib import Path
import numpy as np
from fetch import read
from analyze import ols_predict, rho, SEED

SOURCE = "https://osf.io/download/4wutv/"
CHECK = "4a090cdacb8165881422f6c3d197b01568c4b265ee3ce46b7ef7700db508fc23"
TRAITS = ["Score_Action","Score_Social","Score_Immersion","Score_Goal","Score_Aesthetic"]
OUTCOMES = ["Styles_Casual","Styles_Solo","Styles_Multiplayer","Styles_Community","Styles_Abstract","Score_Puzzle"]
FAVORITES = [f"FavouriteGame{i}" for i in range(1,4)]


def data():
    raw=read(SOURCE)
    if hashlib.sha256(raw).hexdigest()!=CHECK:
        raise RuntimeError("Source changed. Reconcile the OSF release first.")
    # Retain only trait scores, style responses and the specified favorite-mention flag.
    numeric=[]
    favorite=[]
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
        numeric.append([float(row[k]) for k in TRAITS+OUTCOMES])
        favorite.append(any("dark souls" in row[k].casefold() for k in FAVORITES))
    values=np.array(numeric)
    assert values.shape==(332,11) and 0<=values.min()<=values.max()<=100 and sum(favorite)==16
    return values[:,:5],values[:,5:],np.array(favorite)


def describe(x, y, mask):
    return {"n":int(mask.sum()),
            "trait_means":{k:float(v) for k,v in zip(TRAITS,x[mask].mean(0))},
            "style_means":{k:float(v) for k,v in zip(OUTCOMES,y[mask].mean(0))},
            "challenge_quartiles":np.quantile(x[mask,0],[.25,.5,.75]).tolist(),
            "social_quartiles":np.quantile(x[mask,1],[.25,.5,.75]).tolist(),
            "narrative_quartiles":np.quantile(x[mask,2],[.25,.5,.75]).tolist()}


def diff(a,b):
    rng=np.random.default_rng(SEED)
    d=rng.choice(a,(5000,len(a))).mean(1)-rng.choice(b,(5000,len(b))).mean(1)
    return [float(a.mean()-b.mean()),*np.quantile(d,[.025,.975]).tolist()]


def evaluate():
    X,Y,fav=data()
    high=X[:,0]>=np.quantile(X[:,0],.75)
    social=X[:,1]
    lower=high & (social<=np.quantile(social,.25))
    upper=high & (social>=np.quantile(social,.75))
    sums={"all":np.ones(len(X),bool),"mentioned":fav,"other":~fav,"high":high,
          "high_less_social":lower, "high_more_social":upper}
    out={key:describe(X,Y,mask) for key,mask in sums.items()}
    out["challenge_difference"]=diff(X[fav,0],X[~fav,0])
    out["high_challenge_social_style_gap"]={k:diff(Y[upper,j],Y[lower,j]) for j,k in enumerate(OUTCOMES)}
    out["high_challenge_share_mention"]=int((fav&high).sum())
    out["challenge_social_rho"]=rho(X[:,0],X[:,1])
    # Test the extra value of multiple explicitly stated preferences over one dimension.
    # Same questionnaire, no transfer to real play is implied. Keep all six outcomes.
    out["cv"]={}
    for j,label in enumerate(OUTCOMES):
        y=Y[:,j]
        errors={}
        for key,A in {"mean":X[:,:0],"challenge":X[:,:1],"all_traits":X}.items():
            rng=np.random.default_rng(SEED)
            err=np.zeros((20,len(X)))
            for repetition in range(20):
                for test in np.array_split(rng.permutation(len(X)),5):
                    train=np.setdiff1d(np.arange(len(X)),test)
                    p=ols_predict(A,y,train,test,penalty=10.)
                    err[repetition,test]=(y[test]-p)**2
            errors[key]=err.mean(0)
        out["cv"][label]={k:float(1-v.mean()/errors["mean"].mean()) for k,v in errors.items()}
    return out


if __name__=="__main__":
    result=evaluate()
    for k,v in result.items():
        if isinstance(v,dict) and "n" in v:
            print(k,v["n"],[round(x,2) for x in v["trait_means"].values()],
                  [round(x,2) for x in v["style_means"].values()])
        else:
            print(k,v)
    Path(__file__).with_name("traits_results.json").write_text(json.dumps(result,indent=2,allow_nan=False)+"\n",newline="\n")
