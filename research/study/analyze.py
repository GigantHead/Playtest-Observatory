"""Exploratory tests of released data. Python 3.10+, NumPy. No network access."""
from collections import Counter, defaultdict
import csv
from datetime import datetime
from itertools import combinations
import json
from pathlib import Path
import numpy as np
from fetch import DATA, check_files

LABELS = ("confusion", "engagement", "frustration", "boredom", "neutral")
REP = 5000
SEED = 741907


def table(name):
    with (DATA / f"{name}.csv").open(encoding="utf-8-sig", newline="") as src:
        return list(csv.DictReader(src))


def document(name):
    return json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))


def array(data):
    return np.asarray(data, dtype=float)


def ranks(x):
    x = np.asarray(x)
    return ((x[:, None] > x).sum(1) + .5 * (x[:, None] == x).sum(1))


def rho(x, y):
    if np.std(x) < 1e-12 or np.std(y) < 1e-12:
        return None
    return float(np.corrcoef(ranks(x), ranks(y))[0, 1])


def row_groups(labels):
    labels = np.asarray(labels)
    return [np.flatnonzero(labels == g) for g in np.unique(labels)]


def ci(delta, groups, equal_weight=True):
    # Percentile intervals conditional on the fitted out-of-fold predictions.
    # This is a sensitivity analysis. It does not estimate training-set uncertainty.
    rng = np.random.default_rng(SEED)
    diffs = array([delta[g].sum() for g in groups])
    n = array([len(g) for g in groups])
    samples = rng.integers(0, len(n), size=(REP, len(n)))
    boot = (diffs/n)[samples].mean(1) if equal_weight else diffs[samples].sum(1) / n[samples].sum(1)
    return np.quantile(boot, [.025, .975]).tolist()


def ols_predict(x, y, train, test, penalty=3.):
    # Include an unpenalized intercept and standardize using the training fold only.
    x = x.reshape(len(y), -1)
    z = (x - x[train].mean(axis=0)) / np.maximum(x[train].std(axis=0), 1e-8)
    w = z[train]
    beta = np.linalg.solve(w.T @ w + penalty * np.eye(w.shape[1]), w.T @ (y[train]-y[train].mean()))
    return np.clip(y[train].mean() + z[test] @ beta, 0, 100)


def concordance(pred, truth, groups, gap=0):
    available = used = 0
    points = []
    for group in groups:
        for a, b in combinations(group, 2):
            if abs(truth[a] - truth[b]) < 1e-9:
                continue
            available += 1
            if abs(pred[a] - pred[b]) < gap:
                continue
            used += 1
            points.append(.5 if abs(pred[a] - pred[b]) < 1e-9
                          else float((pred[a]-pred[b]) * (truth[a]-truth[b]) > 0))
    return dict(compared=used, eligible=available, concordance=float(np.mean(points)) if points else None)


def board_data():
    post = document("post")
    pre = document("pre")["human_fun"]
    meta = document("games")
    types = document("types")
    llm = document("llm")
    ids = sorted(post)
    assert len(ids) == 41 and len(set(ids)) == 41 and all(types[g] == meta[g]["label"] for g in ids)
    expected = array([np.mean(pre[g]) for g in ids])
    experienced = array([np.mean(post[g]) for g in ids])
    for responses in (pre, post, *llm.values()):
        for g in ids:
            assert 0 <= min(responses[g]) <= max(responses[g]) <= 100
    area = array([meta[g]["board-x"] * meta[g]["board-y"] for g in ids])
    # No human_payoff, human_draw, llm or humans columns from the simulations.
    sims = {}
    for name in ("local", "random", "expert"):
        rows = table(name)
        data = {r["game_id"]: [float(r[k]) for k in ("emd", "challenge", "len")] for r in rows}
        assert len(data) == len(rows) == (120 if name == "expert" else 121)
        assert set(ids) <= data.keys()
        e, c, l = array([data[g] for g in ids]).T
        assert np.all(np.isfinite([e, c, l]))
        sims[name] = np.column_stack([e, c, l, l*l])
    lang = {k: array([np.mean(scores[g]) for g in ids]) for k, scores in llm.items()}
    vote = np.mean(list(lang.values()), axis=0)
    local = sims["local"]
    features = {
        "mean": np.zeros((len(ids), 0)),
        "area": np.column_stack([area, area*area]),
        "length": local[:, 2:],
        "balance_skill": local[:, :2],
        **sims, **lang, "language_pool": vote,
        "local_language": np.column_stack([local, vote]),
        "local_area": np.column_stack([local, area, area*area]),
        "human_expectation": expected,
    }
    summary = dict(games=len(ids), bands=dict(Counter(types[g] for g in ids)),
                   post_ratings=sum(len(post[g]) for g in ids), pre_ratings=sum(len(pre[g]) for g in ids),
                   post_range=[min(map(len, post.values())), max(map(len, post.values()))],
                   post_mean=float(experienced.mean()), pre_mean=float(expected.mean()),
                   direct_expectation_to_post_mae=float(np.mean(np.abs(experienced-expected))),
                   pre_post_rho=rho(expected, experienced))
    return features, experienced, expected, [types[g] for g in ids], summary


def board_study():
    features, post, pre, labels, report = board_data()
    groups = row_groups(labels)
    report["raw_rating_rho_post"] = {k: rho(v, post) for k, v in features.items() if v.ndim == 1}
    for target, y in (("after_play", post), ("expected_only", pre)):
        models = {}
        for name, x in features.items():
            if target == "expected_only" and name == "human_expectation":
                continue
            pred = np.full(len(y), np.nan)
            for test in groups:
                train = np.setdiff1d(np.arange(len(y)), test)
                assert set(np.array(labels)[test]).isdisjoint(np.array(labels)[train])
                pred[test] = ols_predict(x, y, train, test)
            assert np.isfinite(pred).all()
            models[name] = pred
        summary = {}
        for name, pred in models.items():
            loss = np.abs(y - pred)
            delta = loss - np.abs(y-models["mean"])
            summary[name] = dict(
                mae=float(loss.mean()), delta_mean=float(delta.mean()),
                interval_delta_mean=ci(delta, groups, equal_weight=False),
                families_better=int(sum(delta[g].mean() < -1e-9 for g in groups)),
                family_mae={labels[g[0]]: float(loss[g].mean()) for g in groups},
                within_family={str(gap): concordance(pred, y, groups, gap) for gap in (0, 5, 10)})
        report[target] = summary
        for ref, cand in [("area","local"), ("local","local_language"), ("local","length"), ("language_pool","local")]:
            d = abs(y-models[cand]) - abs(y-models[ref])
            summary[cand]["delta_vs_"+ref] = [float(d.mean()), *ci(d, groups, equal_weight=False)]
        # Fixed regularization sensitivity. No choosing the best value after the fact.
        report[target+"_sensitivity"] = {}
        for penalty in (0.3, 30.):
            def mae(x):
                out = np.zeros(len(y))
                for test in groups:
                    train = np.setdiff1d(np.arange(len(y)), test)
                    out[test] = ols_predict(x, y, train, test, penalty)
                return float(abs(y-out).mean())
            report[target+"_sensitivity"][str(penalty)] = {k: mae(features[k]) for k in
                                                          ("area", "local", "length", "language_pool", "local_language")}
    return report


def parse_when(row):
    return datetime.fromisoformat(row["Timestamp"])


def by_session(rows):
    out = defaultdict(list)
    for row in rows:
        out[row["SessionID"]].append(row)
    return out


def trace_data():
    sess = {v["SessionID"]: v for v in table("sessions")}
    events, clicks, surveys = [by_session(table(name)) for name in ("events", "clicks", "surveys")]
    assert len(sess) == 40 and sess.keys() == surveys.keys() == events.keys() == clicks.keys()
    assert sum(map(len, surveys.values())) == 747
    assert all(len({r["UserID"] for r in events[s]+clicks[s]+surveys[s]+[sess[s]]}) == 1 for s in sess)
    device = {s: sess[s]["UserID"] for s in sess}
    observations, targets, session_ids, starts = [], [], [], []
    for s in sorted(sess):
        ev = sorted(events[s], key=parse_when)
        submitted = {parse_when(r): r for r in surveys[s]}
        prompts = [r for r in ev if r["Type"] == "survey"]
        assert len(prompts) == 2 * len(submitted) == 2 * len(surveys[s])
        origin = next(parse_when(row) for row in ev if row["Type"] == "consent")
        src = origin
        press = sorted([(parse_when(r),r) for r in clicks[s]
                        if r["Action"] == "pressed" and r["ButtonIndex"] in ("1","2")], key=lambda pair: pair[0])
        acts = [(parse_when(r),r) for r in ev if r["Type"] in ("interaction","plan")]
        for i, (a, b) in enumerate(zip(prompts[::2], prompts[1::2])):
            assert a["Description"] == "Survey popped up." and b["Description"] == "Survey submitted by user."
            start, end = map(parse_when, (a,b))
            assert src <= start <= end
            r = submitted.pop(end)
            chosen = {r["Emotion1"], r["Emotion2"]} - {""}
            assert chosen and chosen.issubset(LABELS)
            targets.append([int(k in chosen) for k in LABELS])
            # Seconds only. Keep strict bounds so an answer click cannot enter this window.
            actions = [(when,v) for when,v in acts if src < when < start]
            down = [(when,v) for when,v in press if src < when < start]
            hit = [v["Hit"] for _,v in down if v["Hit"]]
            failed = [v for _,v in actions if v["Result"]=="failure"]
            succeeded = [v for _,v in actions if v["Result"]=="success"]
            same = Counter((v["Utility"],v["Hit"]) for v in failed)
            features = [
                i+1, (start-origin).total_seconds(), (start-src).total_seconds(),
                len(down),len(set(hit)),sum(a==b for a,b in zip(hit,hit[1:])),
                len(failed),len(succeeded),sum(v["Type"]=="plan" for _,v in actions),
                max(same.values(),default=0),sum(v["Utility"]=="examined" for _,v in actions),
                (start-down[-1][0]).total_seconds() if down else (start-src).total_seconds(),
            ]
            observations.append(features)
            session_ids.append(s)
            starts.append(start)
            src = end
        assert not submitted
    X, Y = array(observations), array(targets)
    assert np.isfinite(X).all() and np.all(X>=0) and len(Y) == 747
    session_ids = np.array(session_ids)
    devices = np.array([device[s] for s in session_ids])
    return X, Y, session_ids, devices


def logistic_fit(X, y, weights, penalty):
    """Weighted regularized logistic regression, no penalty on intercept."""
    coef = np.zeros(X.shape[1])
    diag = np.eye(len(coef)) * penalty
    diag[0,0] = 0
    for _ in range(60):
        p = 1/(1+np.exp(-np.clip(X @ coef, -35, 35)))
        grad = X.T @ ((p-y)*weights) + diag @ coef
        h = X.T @ ((weights*p*(1-p))[:, None]*X) + diag
        delta = np.linalg.solve(h, grad)
        coef -= delta
        if np.max(np.abs(delta)) < 1e-8:
            return coef
    raise ArithmeticError("Fit did not converge")


def predict_grouped(x, y, folds, weights, penalty=20.):
    pred = np.full(len(y), np.nan)
    for test in folds:
        train = np.setdiff1d(np.arange(len(y)), test)
        X = x.reshape(len(y), -1)
        Z = (X - X[train].mean(0)) / np.maximum(X[train].std(0), 1e-6)
        design = np.column_stack([np.ones(len(y)), np.clip(Z, -6, 6)])
        coeff = logistic_fit(design[train], y[train], weights[train], penalty)
        pred[test] = 1/(1+np.exp(-np.clip(design[test] @ coeff, -35, 35)))
    assert np.isfinite(pred).all() and np.all((pred >= 0)&(pred <= 1))
    return pred


def top_quarter(y, pred, groups):
    # Fixed budget per session. Fractional weighting at the boundary avoids order bias.
    results, selected = [], 0
    for g in groups:
        k = int(np.ceil(len(g)/4))
        vals = pred[g]
        cut = sorted(vals, reverse=True)[k-1]
        w = (vals > cut).astype(float)
        w[vals == cut] = (k-w.sum()) / (vals == cut).sum()
        assert np.isclose(w.sum(), k)
        results.append(y[g] @ w / k)
        selected += k
    return array(results), selected


def macro(values, groups):
    return float(np.mean([np.mean(values[g]) for g in groups]))


def trace_study():
    X, Y, sessions, devices = trace_data()
    groups = row_groups(sessions)
    device_groups = row_groups(devices)
    assert len(groups) == 40 and len(device_groups) == 2
    w = np.zeros(len(X))
    for g in groups:
        w[g] = len(X)/len(groups)/len(g)
    features = np.log1p(X)
    common = {
        "prevalence": np.empty((len(X), 0)), "clock": features[:, :3],
        "actions": features[:, 3:], "combined": features,
    }
    counts = Counter(v["Version"] for v in table("sessions"))
    assert len({(v["Version"], v["UserID"]) for v in table("sessions")}) == 2
    report = dict(sessions=len(groups), builds=dict(counts), device_sizes=sorted(len(g) for g in device_groups),
                  surveys=len(X), two_labels=int((Y.sum(1)==2).sum()),
                  overlap_confused_engaged=int(Y[:,0] @ Y[:,1]),
                  assistance_sessions=len(by_session(table("interventions"))),
                  intervention_records=len(table("interventions")))
    for i, label in enumerate(LABELS):
        y = Y[:, i]
        history = np.zeros((len(y), 3))
        for g in groups:
            for j, r in enumerate(g):
                if j:
                    history[r] = [1, y[g[j-1]], y[g[:j]].mean()]
        candidates = {**common, "prior_answers": np.column_stack([features[:, :3], history]),
                      "combined_prior": np.column_stack([features, history])}
        est = {k:predict_grouped(v,y,groups,w) for k,v in candidates.items()}
        summary = dict(responses=int(y.sum()), rate=macro(y, groups))
        for k, p in est.items():
            loss = (y-p)**2
            delta = loss - (y-est["clock"])**2
            top, n = top_quarter(y,p,groups)
            clock_top,_ = top_quarter(y,est["clock"],groups)
            diff = top-clock_top
            summary[k] = dict(
                brier=macro(loss,groups), delta_clock=macro(delta,groups), interval_delta_clock=ci(delta,groups),
                selected=n, top_rate=float(top.mean()), top_delta_clock=float(diff.mean()),
                top_interval_vs_clock=ci(diff, [np.array([j]) for j in range(len(groups))]))
        for k, ref in [("combined_prior","prior_answers"), ("combined","prevalence")]:
            delta = (y-est[k])**2 - (y-est[ref])**2
            summary[k]["delta_vs_"+ref] = [macro(delta,groups), *ci(delta,groups)]
        device_results = {}
        for k,v in common.items():
            p = predict_grouped(v,y,device_groups,w)
            device_results[k] = {str(len(g)):macro((y[g]-p[g])**2,row_groups(sessions[g])) for g in device_groups}
        summary["other_device_brier"] = device_results
        summary["penalty_sensitivity"] = {
            str(lam): {k:macro((y-predict_grouped(common[k],y,groups,w,lam))**2,groups)
                       for k in ("clock", "combined")} for lam in (2.,200.)}
        report[label] = summary
    # A different question. Are session aggregates monotone with reported enjoyment?
    # Only participants with final responses. No demographics or free text are used.
    scores = {r["SessionID"]: float(r["ENJ"]) for r in table("minipxi")}
    assert len(scores) == 32 and set(scores) <= set(sessions)
    kept = [g for g in groups if sessions[g[0]] in scores]
    enjoyment = array([scores[sessions[g[0]]] for g in kept])
    measures = {k:[Y[g,i].mean() for g in kept] for i,k in enumerate(LABELS)}
    measures.update(prompt_count=[len(g) for g in kept], failures_per_window=[X[g,6].mean() for g in kept],
                    presses_per_window=[X[g,3].mean() for g in kept])
    report["end_enjoyment"] = {"sessions":len(kept), "missing":len(groups)-len(kept),
                               "rho":{k:rho(v,enjoyment) for k,v in measures.items()}}
    return report


def run():
    if not __debug__:
        raise RuntimeError("Run without -O to enable the data integrity checks.")
    check_files()
    return {"board":board_study(), "trace":trace_study()}


if __name__ == "__main__":
    results = run()
    target = Path(__file__).with_name("computed.json")
    target.write_text(json.dumps(results, indent=2, allow_nan=False) + "\n", encoding="utf8",newline="\n")
    print("Wrote", target.name)
    for method, entry in results["board"]["after_play"].items():
        print(f"{method:20} MAE {entry['mae']:.3f}  within-family agreement {entry['within_family']['0']['concordance']:.3f}")
    for key in LABELS:
        row = results["trace"][key]
        print(key, {m:round(row[m]["brier"],4) for m in ("prevalence", "clock", "actions", "combined", "prior_answers", "combined_prior")})
