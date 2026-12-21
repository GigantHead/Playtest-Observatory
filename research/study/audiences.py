"""Separate rating style from preference using held-out people and held-out variants."""
from collections import defaultdict, Counter
from itertools import combinations
import json
from pathlib import Path
import numpy as np
from analyze import array, document, ols_predict, row_groups, board_data, ci, macro
from fetch import check_files


def read_panels():
    raw=document("matches")
    pub=document("post")
    fields=defaultdict(list)
    pairs=defaultdict(dict)
    scores=defaultdict(list)
    ids=sorted(pub)
    for idx,game in enumerate(ids):
        m=raw[game]
        for k,kind in enumerate(m["judgement_type"]):
            if kind!="fun":
                continue
            judgements=m["player_judgements"][k]
            outcome=m["outcome"][k]
            assert len(judgements)==2 and (outcome=="Draw" or outcome in judgements)
            panel=pairs[m["arena"][k]]
            for player,(rating,opponent) in judgements.items():
                if np.isfinite([rating,opponent]).all():
                    fields[player].extend((rating,opponent))
                result = 0 if outcome=="Draw" else (1 if outcome==player else -1)
                person=panel.setdefault(player,{})
                assert idx not in person
                person[idx]=(rating,result)
                if np.isfinite(rating):
                    scores[game].append((player,rating))
    assert len(pairs)==76 and len(fields)==152
    # Match the two steps in the source authors' notebook to account for exclusions.
    concentrated={p for p,values in fields.items()
                  if np.mean([45<v<55 or 0<=v<10 or v>90 for v in values])>.8}
    kept=removed=0
    for game in ids:
        y=array([v for p,v in scores[game] if p not in concentrated])
        drop=int(len(y)*.1)
        # Match the source's leave-one-out distance and tie order, exactly.
        order=sorted(range(len(y)),key=lambda i:abs(y[i]-np.delete(y,i).mean()),reverse=True)
        assert sorted(y[order[drop:]])==sorted(pub[game]), "Unexpected source filter"
        kept+=len(y)-drop
        removed+=drop
    assert kept==798
    summaries=dict(arenas=len(pairs),raters=len(fields),raw=sum(map(len,scores.values())),
                   concentrated_raters=len(concentrated),trimmed_ratings=removed,published=kept)
    M=len(ids)
    people=[]
    design=[]
    for panel in pairs.values():
        assert len(panel)==2
        for person in panel.values():
            assert len(person)==6
            mat=np.full((M,2),np.nan)
            for g,row in person.items():
                mat[g,:]=row
            people.append(mat)
            design.append(tuple(sorted(person)))
    Y,O=np.stack(people).transpose((2,0,1))
    unique=sorted(set(design))
    blocks=np.array([unique.index(r) for r in design])
    assert len(unique)==8 and np.all(blocks[::2]==blocks[1::2]) and np.isfinite(Y).sum()==911
    assert all(set(u)&set(v)==set.intersection(*[set(j) for j in unique]) for u,v in combinations(unique,2))
    summaries["common_variants"]=len(set.intersection(*[set(j) for j in unique]))
    return Y,O,blocks,summaries


def score(order,answer):
    return .5 if abs(order)<1e-8 else float(order*answer>0)


def mask_test(Y,blocks):
    # Retrospective cross-fitted group signal from one pair of anchors.
    X=board_data()[0]["local"]
    outcomes=defaultdict(list)
    for i,y in enumerate(Y):
        j=np.flatnonzero(np.isfinite(y))
        pool=Y[np.arange(len(Y))//2!=i//2]
        base=np.nanmean(pool[:,j],axis=0)
        order=np.argsort(X[j,1],kind="stable")
        a,b=order[0],order[-1]
        diff=(y[j[b]]-y[j[a]])-(base[b]-base[a])
        bucket="higher" if diff>=10 else "lower" if diff<=-10 else "unclear"
        held=order[1:-1]
        votes=[]
        for u,v in combinations(held,2):
            if X[j[v],1]-X[j[u],1] < .05:
                continue
            votes.append(score(y[j[v]]-y[j[u]],1))
        if votes:
            outcomes[bucket].append((i,blocks[i],float(np.mean(votes))))
    return {k:dict(raters=len(v),mean=float(np.mean([x[2] for x in v])),
                   sets=len(set(x[1] for x in v)),arenas=len(set(x[0]//2 for x in v)))
            for k,v in outcomes.items()}


def arena_eval():
    Y,O,blocks,report=read_panels()
    features,_,_,families,_=board_data()
    X=features["local"][:,:3]
    X=(X-X.mean(0))/X.std(0)   # fixed catalog of unlabelled simulation attributes
    arenas=np.arange(len(Y))//2
    raw=np.nanmean(Y,0)
    report["untrimmed_mae"]={}
    for name in ("mean","local","language_pool","local_language"):
        pred=np.zeros_like(raw)
        for test in row_groups(families):
            train=np.setdiff1d(np.arange(len(raw)),test)
            pred[test]=ols_predict(features[name],raw,train,test)
        report["untrimmed_mae"][name]=float(abs(pred-raw).mean())
    disagreement=Counter()
    for i in range(0,len(Y),2):
        for u,v in combinations(np.flatnonzero(np.isfinite(Y[i]+Y[i+1])),2):
            d=(Y[i,u]-Y[i,v])*(Y[i+1,u]-Y[i+1,v])
            key="tie" if d==0 else "opposed" if d<0 else "same"
            disagreement[key]+=1
            if O[i,u]==O[i,v] and O[i+1,u]==O[i+1,v]:
                disagreement["same_outcome_"+key]+=1
    report["opponents"]=dict(disagreement)
    report["anchors"]=mask_test(Y,blocks)
    for method in ("other_arenas","other_sets"):
        results=defaultdict(list)
        base_for_sets={}
        # The common game is omitted from training and evaluation for the unseen-sets test.
        if method=="other_sets":
            common=np.flatnonzero(np.isfinite(Y).sum(axis=0)>60)
            assert len(common)==1
            for group in np.unique(blocks):
                fit=blocks!=group
                counts=np.isfinite(Y[fit]).sum(0)
                train=np.setdiff1d(np.flatnonzero(counts>0),common)
                test=np.flatnonzero(counts==0)
                target=np.nansum(Y[fit],axis=0)/np.maximum(1,counts)
                m=np.full(Y.shape[1],np.nan)
                m[test]=ols_predict(features["local_language"],target,train,test)
                base_for_sets[group]=m
        for i,y in enumerate(Y):
            base=np.nanmean(Y[arenas!=arenas[i]],axis=0) if method=="other_arenas" else base_for_sets[blocks[i]]
            known=np.flatnonzero(np.isfinite(y+base))
            other=Y[i^1]
            for a,b in combinations(known,2):
                anchors=known[(known!=a)&(known!=b)]
                assert a not in anchors and b not in anchors and len(anchors)>=2
                r=y[anchors]-base[anchors]
                before=base[[a,b]]
                shift=np.sum(r)/(len(r)+2)
                pred={"shared":before, "scale":before+shift}
                for key,cols in (("length",[2]),("balance",[0]),("skill_reward",[1]),("profile",[0,1,2])):
                    # Residual slopes are shrunk. Trait signs are never chosen using target answers.
                    x=X[anchors][:,cols]
                    u=x-x.mean(0)
                    V=(X[[a,b]][:,cols]-x.mean(0))
                    for k in ([1,6,24] if key=="profile" else [6]):
                        W=V@np.linalg.solve(u.T@u+k*np.eye(len(cols)),u.T)
                        pred[key if k==6 else key+str(k)] = pred["scale"]+W@r
                        if key=="profile" and k==6:
                            # Opponent shares all these events. Use as a mismatched preference comparator.
                            alt=other[anchors]-base[anchors]
                            pred["opponent"]=pred["scale"]+W@np.nan_to_num(alt)
                for key,v in pred.items():
                    diff=y[a]-y[b]
                    hit=score(v[0]-v[1],diff) if abs(diff)>0 else np.nan
                    loss=float(abs(y[[a,b]]-np.clip(v,0,100)).mean())
                    results[key].append([i,arenas[i],blocks[i],loss,hit,O[i,a]==O[i,b]])
        def stats(metric,mask):
            values={}
            for key,rows in results.items():
                data=array(rows)
                keep=np.isfinite(data[:,metric])
                if mask:
                    keep&=data[:,5]>0
                clean=data[keep]
                groups=row_groups(clean[:,0])
                who=[int(clean[g[0],0]) for g in groups]
                values[key]=array([clean[g,metric].mean() for g in groups])
            groups=row_groups(arenas[who])
            blockgroups=row_groups(blocks[who])
            ref=values["scale"]
            out=dict(people=len(who), pairs=len(clean), arenas=len(groups))
            for k,v in values.items():
                d=v-ref
                out[k]=dict(value=float(v.mean()), delta_scale=float(d.mean()),
                            interval_delta_scale=ci(d,groups,equal_weight=False),
                            blocks=[float(v[g].mean()) for g in blockgroups])
            return out
        report[method]=dict(mae=stats(3,False), ranking=stats(4,False), outcome_matched=stats(4,True))
    return report


if __name__=="__main__":
    check_files()
    res=arena_eval()
    print({k:v for k,v in res.items() if not k.startswith("other_")})
    for case in ("other_arenas","other_sets"):
        for metric,report in res[case].items():
            print(case,metric,report['pairs'],report['people'],{k:round(r['value'],4) for k,r in report.items() if isinstance(r,dict)},report['profile']['interval_delta_scale'])
    Path(__file__).with_name("audience_results.json").write_text(json.dumps(res,indent=2,allow_nan=False)+"\n",newline="\n")
