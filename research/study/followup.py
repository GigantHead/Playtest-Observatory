"""Exploratory follow-ups motivated by the primary results, never a new test set."""
from itertools import combinations
import json
from pathlib import Path
import numpy as np
from analyze import (SEED, LABELS, board_data, row_groups, ols_predict, trace_data,
                     predict_grouped, macro, ci, check_files)


def margin_analysis():
    x,y,_,families,_ = board_data()
    groups = row_groups(families)
    pred = {}
    for k in ("local", "language_pool", "local_language", "area"):
        pred[k] = np.zeros(len(y))
        for test in groups:
            train = np.setdiff1d(np.arange(len(y)), test)
            pred[k][test] = ols_predict(x[k], y, train, test)
    a,b = np.array([pair for g in groups for pair in combinations(g, 2)]).T
    assert np.all(y[a]!=y[b])
    d = {k:v[a]-v[b] for k,v in pred.items()}
    agree = (d["local"]*d["language_pool"])>0
    report = {}
    which = np.asarray(families)[a]
    def score(sel, direction):
        hit = ((y[a]-y[b])*direction > 0)
        fam = np.unique(which[sel])
        tally = [[int(hit[sel & (which==g)].sum()), int((sel & (which==g)).sum())] for g in fam]
        equal = np.mean([v/n for v,n in tally]) if len(tally) else None
        return dict(correct=int((hit & sel).sum()), retained=int(sel.sum()), total=len(a),
                    families=len(fam), macro=equal, by_family=dict(zip(fam,tally)))
    for gap in (0,5,10):
        keep = agree & (abs(d["local"])>=gap) & (abs(d["language_pool"])>=gap)
        report["agree_"+str(gap)] = score(keep,d["local"])
        for key in d:
            # Matched review count, stable sort at the boundary. This uses predictions only.
            select = np.zeros(len(a),bool)
            select[np.argsort(-abs(d[key]),kind="stable")[:keep.sum()]] = True
            report[key+"_matched_"+str(gap)] = score(select,d[key])
        report["defer_"+str(gap)] = score(~keep,d["local_language"])
    # Fixed-design, within-family label permutation. Refit each fold on the shuffled ratings.
    # Restricts the null to rankings within these families, not a claim of exchangeable participants.
    rng = np.random.default_rng(SEED+1)
    reps = 1999
    Y = np.tile(y[:,None],(1,reps+1))
    for g in groups:
        Y[g,1:] = y[g][np.argsort(rng.random((len(g),reps)),axis=0)]
    for key in ("local","language_pool","local_language"):
        Z = np.zeros_like(Y)
        for test in groups:
            train = np.setdiff1d(np.arange(len(y)),test)
            m = x[key].reshape(len(y),-1)
            v = (m-m[train].mean(0))/np.maximum(m[train].std(0),1e-8)
            w = v[train]
            A = np.linalg.solve(w.T@w+3*np.eye(w.shape[1]), w.T)
            center = Y[train].mean(0)
            Z[test] = np.clip(center+v[test]@A@(Y[train]-center),0,100)
        assert np.allclose(pred[key],Z[:,0])
        sign = np.sign(Y[a]-Y[b])*np.sign(Z[a]-Z[b])
        score_vec = (sign*.5+.5).mean(0)
        report[key+"_shuffle"] = dict(agreement=float(score_vec[0]), null_mean=float(score_vec[1:].mean()),
                                       null_p025_p975=np.quantile(score_vec[1:],[.025,.975]).tolist(),
                                       permutations=reps)
    return report


def early_feedback():
    x, Y, sessions, devices = trace_data()
    groups = row_groups(sessions)
    # Common prediction window begins after the first three prompts. Exclude these prompts
    # from *every* model's targets. Only the specified number of early labels can be used.
    test_rows = np.concatenate([g[3:] for g in groups])
    assert len(set(test_rows)) == 627
    folds = row_groups(sessions[test_rows])
    weights = np.zeros(len(test_rows))
    for g in folds:
        weights[g] = len(weights)/len(folds)/len(g)
    X = np.log1p(x[test_rows])
    out = dict(targets=len(test_rows), sessions=len(groups))
    for i,key in enumerate(LABELS):
        y = Y[test_rows,i]
        labels = {}
        baseline = (predict_grouped(X,y,folds,weights)-y)**2
        for n in (0,1,2,3):
            vals = X
            if n:
                prior = np.repeat([Y[g[:n],i].mean() for g in groups],[len(g)-3 for g in groups])
                vals = np.column_stack([X,prior])
            pred = predict_grouped(vals,y,folds,weights)
            loss = (pred-y)**2
            delta = loss-baseline
            labels[str(n)] = dict(brier=macro(loss,folds), delta=macro(delta,folds), interval=ci(delta,folds))
        out[key] = labels
    return out


if __name__=="__main__":
    check_files()
    result = dict(consensus=margin_analysis(),early=early_feedback())
    Path(__file__).with_name("exploratory.json").write_text(json.dumps(result,indent=2,allow_nan=False)+"\n",newline="\n")
    for k,r in result["consensus"].items():
        print(k,{a:round(v,4) if type(v)!=list else v for a,v in r.items() if a!="by_family"})
    for k in LABELS:
        print(k,[round(v["brier"],4) for v in result["early"][k].values()], result["early"][k]["2"]["interval"])
