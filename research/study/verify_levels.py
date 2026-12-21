"""Independent grouped checks using pandas joins and unscaled normal equations."""
import hashlib
import json
from pathlib import Path
import numpy as np
import pandas as pd
from levels_fetch import DATA, verify


def run():
    verify()
    ref=json.loads(Path(__file__).with_name("level_results.json").read_text())
    a=pd.read_csv(DATA/"robozzle_data.csv", encoding_errors="replace", keep_default_na=False)
    a=a[~a.Difficulty.isin(["?",""])].copy()
    denominator=a.Liked.astype(int)-a.Disliked.astype(int)
    a["target"]=a.Liked.astype(int)/denominator
    a=a.loc[denominator>0]
    b=pd.read_csv(DATA/"Trackmania.csv", sep=";",encoding="latin1",keep_default_na=False)
    c=pd.read_csv(DATA/"course-meta.csv",sep="\t",usecols=["id","attempts","stars","players","clears"])
    d=pd.read_csv(DATA/"courses.csv",sep="\t",usecols=["id","maker"],encoding_errors="replace",keep_default_na=False)
    c=c.sort_values(["attempts","stars"],ascending=False).drop_duplicates("id").merge(d,on="id",validate="1:1")
    assert (len(c),int(c.attempts.sum()),int(c.stars.sum()))==(115032,32665615,795313)
    assert denominator.sum()==376341 and b["Aw."].sum()==614770
    def check(key, author, x, y):
        ids=author.str.strip().str.casefold().replace({"":"<unknown>"})
        assert ids.nunique()==ref[key]["creators"] and len(x)==ref[key]["n"]
        f=ids.map(lambda s:int.from_bytes(hashlib.sha256(s.encode()).digest()[:4],"big")%5).values
        w=np.stack([np.ones_like(x),x,x**2],axis=1)
        num=den=0.
        for i in range(5):
            u=w[f!=i]
            coef=np.linalg.solve(u.T@u,u.T@y[f!=i])
            assert coef[2]<0
            num+=sum((w[f==i]@coef-y[f==i])**2)
            den+=sum((np.mean(y[f!=i])-y[f==i])**2)
        np.testing.assert_allclose(1-num/den,ref[key]["by_level"]["quadratic"]["reduction"],atol=1e-12)
        print("Verified",key,len(x),"levels")
    check("puzzle",a.Author,a.Difficulty.values.astype(float),a.target.values)
    check("racing",b.Author,b["Diff."].values,b["Aw."].values)
    check("platform",c.maker,(1-c.clears/c.players).map(lambda u: round(u,2)).values, (c.stars/c.players).values)


if __name__=="__main__":
    run()
