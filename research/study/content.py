"""Study H. Reported enjoyment across categories with new jobs on each test pair."""
from argparse import ArgumentParser
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
from progress import metrics, prepare, source

VEHICLES = set("""
VAN DIRTBIKE GOLFCART VINTAGECAR MOTORBIKESIDECAR SUV FIRETRUCK RACINGCAR PENNYFARTHING
CAMPERVAN FIREHELICOPTER PRIVATEJET FROLICBOAT MONSTERTRUCK STUNTPLANE FISHINGBOAT
""".split())
PLACES = set("""
BACKYARD PLAYGROUND BUNGALOW DETACHEDHOUSE SHOEHOUSE SKATEPARK STORYBOOKHOUSE FIRESTATION
FRONT TREEHOUSE TEMPLE SUBWAYWASHROOM SUBWAYPLATFORM SEATEMPLE
""".split())
SEED = 221208
CATEGORIES = [sorted(VEHICLES), sorted(PLACES)]


def collect(people, last=False):
    """Keep the last item of a same-category run, then pair it with the next different item."""
    seen = defaultdict(set)
    reach = Counter()
    examples = []
    for person, obs in sorted(people.items()):
        jobs = {}
        for t, job, progress, rating in obs:
            name = job.rsplit("_", 1)[-1]
            if name not in VEHICLES | PLACES:
                continue
            seen[name].add(job)
            if last or name not in jobs:
                jobs[name] = (t, name, progress, rating)
        reach["any"] += int(bool(jobs))
        pending = None
        done = []
        for r in sorted(jobs.values()):
            if pending is None or (r[1] in VEHICLES) == (pending[1] in VEHICLES):
                pending = r
                continue
            vehicle, place = (r, pending) if r[1] in VEHICLES else (pending, r)
            done.append((vehicle[1], place[1], 1 if vehicle[0] > place[0] else -1,
                         vehicle[3], place[3], vehicle[2], place[2]))
            pending = None
            reach["pair_"+str(len(done))] += 1
            if len(done) == 3:
                break
        if len(done) >= 2:
            f = int(sha256(person.encode()).hexdigest()[:8], 16) % 5
            examples.append((f, done))
    assert set(seen) == VEHICLES | PLACES and all(len(s) == 1 for s in seen.values())
    return examples, dict(reach)


def prior(history, cutoff, agree):
    d = [p[3]-p[4] for p in history[:2]]
    m = sum(d)/2
    eligible = abs(m) >= cutoff
    if agree:
        eligible = min(d) >= 50 or max(d) <= -50
    return (int(m > 0) if eligible else 2), m


def sample(data, threshold, minimum, agree):
    groups = defaultdict(Counter)
    kept = []
    for f, pairs in data:
        g, m = prior(pairs, threshold, agree)
        row = groups[("location", "vehicle", "unresolved")[g]]
        row["history"] += 1
        if len(pairs) < 3:
            continue
        row["third"] += 1
        v, p, later, a, b, x, z = pairs[2]
        d = a-b
        row["tied"] += int(d == 0)
        row["within_50"] += int(abs(d) <= 50)
        row["sum_gap"] += d
        if d == 0 or abs(d) < minimum:
            continue
        row["decisive"] += 1
        row["vehicle_higher"] += int(d > 0)
        row["vehicle_later"] += int(later == 1)
        if g < 2:
            kept.append((f, g, int(d > 0), m, pairs))
    for group in groups.values():
        group["share"] = group["vehicle_higher"]/group["decisive"]
        group["mean_gap"] = group.pop("sum_gap")/group["third"]
    return kept, dict(groups)


def design(rows):
    f, g, y, m = (np.array([r[i] for r in rows]) for i in range(4))
    episodes = [r[4] for r in rows]

    def identities(i):
        v = np.array([CATEGORIES[0].index(e[i][0]) for e in episodes])
        p = np.array([CATEGORIES[1].index(e[i][1]) for e in episodes])
        later = np.array([e[i][2] for e in episodes])
        features = np.column_stack([np.eye(len(VEHICLES))[v], np.eye(len(PLACES))[p], later])
        return features, v, p, later

    current, vehicles, places, order = identities(2)
    baseline = np.column_stack([np.ones(len(rows)), current])
    history = np.column_stack([baseline, identities(0)[0], identities(1)[0]])
    previous = np.array([sum([list(pair[3:5] if pair[2] < 0 else pair[3:5][::-1])
                              for pair in e[:2]], []) for e in episodes])
    trend = np.column_stack([previous.mean(1), np.ptp(previous, axis=1), previous[:, -1]-previous[:, 0]])/100
    q = np.array([e[2][5:] for e in episodes])
    return dict(f=f, g=g, y=y, signed=np.clip(m/100, -3, 3), order=order, last=identities(1)[3],
                v=vehicles, p=places, base=baseline, history=history, trend=trend,
                progress=np.column_stack([baseline, q, q*q]))


def ridge(train, y, w):
    system = train.T @ (w[:, None] * train)
    system.flat[::len(system)+1] += 10
    system[0, 0] -= 10
    return np.linalg.solve(system, train.T @ (w*y))


def fitted(x, binary, y, train, test, w):
    """Add one profile coefficient to the context fit. Return unrounded probabilities."""
    z = np.column_stack([x, binary])
    if w[train].sum() == 0:
        return np.full(len(test), .5), np.full(len(test), .5), np.full(len(test), .5)
    a = ridge(x[train], y[train], w[train])
    b = ridge(z[train], y[train], w[train])
    base = x[test] @ a
    center = x[test] @ b[:-1]
    correction = binary[test]*b[-1]
    return tuple(np.clip(v, 0, 1) for v in (base, center+correction, center-correction))


def parts(f):
    for fold in np.unique(f):
        yield np.flatnonzero(f != fold), np.flatnonzero(f == fold)


def fit_all(d):
    f, g, y, x = [d[k] for k in ("f", "g", "y", "base")]
    n = len(g)
    sign = 2*g-1
    out = defaultdict(lambda: np.zeros(n))
    out["chance"] = np.full(n, .5)
    out["signed_rule"] = g.astype(float)
    w = np.ones(n)
    support = []
    for t, k in parts(f):
        out["pooled"][k] = (y[t].sum()+1)/(len(t)+2)
        for level in (0, 1):
            match = t[g[t] == level]
            out["group"][k[g[k] == level]] = (y[match].sum()+1)/(len(match)+2)
        for feature, label, localized in [
                ("base", "context", "localized"), ("history", "history", "history_group"),
                ("progress", "progress", "progress_group")]:
            a, b, c = fitted(d[feature], sign, y, t, k, w)
            out[label][k] = a
            out[localized][k] = b
            if feature == "base":
                out["swapped"][k] = c
        z = np.column_stack([x, d["signed"]])
        r = np.column_stack([x, d["trend"]-d["trend"][t].mean(0)])
        for key, features in (("continuous", z), ("rating_style", r)):
            out[key][k] = np.clip(features[k] @ ridge(features[t], y[t], w[t]), 0, 1)
        targets = defaultdict(list)
        for i in k:
            targets[d["v"][i], d["p"][i]].append(i)
        for (v, p), ix in targets.items():
            a = t[(d["v"][t] != v) & (d["p"][t] != p)]
            u, z, _ = fitted(x, sign, y, a, ix, w)
            out["novel"][ix], out["novel_group"][ix] = u, z
            support.extend([len(a)]*len(ix))
    return dict(out), dict(minimum=min(support), median=float(np.median(support)), empty=support.count(0))


def compare(d, estimates):
    y = d["y"]
    errors = {k: (s-y)**2 for k, s in estimates.items()}
    return {k: float((errors[u]-errors[v]).mean()) for k, u, v in (
        ("context", "context", "localized"), ("swapped", "swapped", "localized"),
        ("novel", "novel", "novel_group"), ("history", "history", "history_group"),
        ("progress", "progress", "progress_group"), ("rating_style", "rating_style", "localized"))}


def checks(d, estimates):
    f, g, y, x = [d[k] for k in ("f", "g", "y", "base")]
    rng = np.random.default_rng(SEED)
    n = len(g)
    folds = list(parts(f))
    weights = np.ones(n)

    def refit(labels, w):
        diff = np.zeros(n)
        for tr, te in folds:
            a, b, _ = fitted(x, 2*labels-1, y, tr, te, w)
            diff[te] = (a-y[te])**2 - (b-y[te])**2
        return float(diff @ w/n)

    observed = (estimates["context"]-y)**2-(estimates["localized"]-y)**2
    np.testing.assert_allclose(refit(g, weights), observed.mean(), atol=1e-12)
    fixed, boot, shares = [], [], []
    for b in range(5000):
        ix = rng.integers(n, size=n)
        fixed.append(observed[ix].mean())
        if (g[ix] == 0).any() and (g[ix] == 1).any():
            shares.append(y[ix][g[ix] == 1].mean()-y[ix][g[ix] == 0].mean())
        if b < 2000:
            boot.append(refit(g, np.bincount(ix, minlength=n)))

    strata = defaultdict(list)
    for i in range(n):
        strata[d["v"][i], d["p"][i], d["order"][i]].append(i)
    varied = [np.array(indices) for indices in strata.values() if np.ptp(g[indices]) > 0]
    tail = 0
    for _ in range(2000):
        labels = g.copy()
        for k in varied:
            labels[k] = rng.permutation(g[k])
        tail += int(refit(labels, weights) >= observed.mean()-1e-12)

    def ci(samples):
        return np.quantile(samples, [.025, .975]).tolist()

    return dict(raw_gap=float(y[g == 1].mean()-y[g == 0].mean()), raw_gap_fixed=ci(shares),
                fixed_5000=ci(fixed), refit_2000=ci(boot), exact_cells=len(strata), mixed_cells=len(varied),
                can_vary=sum(len(x) for x in varied), shuffle_tail=tail, shuffle_draws=2000,
                shuffle_fraction=(1+tail)/2001)


def orders(d, pred):
    out = {}
    g, y = d["g"], d["y"]
    for which in ("order", "last"):
        for sign in (-1, 1):
            mask = d[which] == sign
            values = dict(n=int(mask.sum()))
            improvement = (y-pred["context"])**2-(y-pred["localized"])**2
            values["gain"] = float(improvement[mask].mean()) if mask.any() else None
            for group in (0, 1):
                a = y[mask & (g == group)]
                values["location" if group == 0 else "vehicle"] = [int(a.sum()), len(a)]
            out[which+("_vehicle_later" if sign == 1 else "_location_later")] = values
    return out


def analyze(people):
    result = {}
    first, primary_counts = collect(people)
    for key, k, minimum, agree in [
        ("primary", 50, 0, False), ("cut_1", 1, 0, False), ("cut_100", 100, 0, False),
        ("consistent", 50, 0, True), ("target_50", 50, 50, False), ("last", 50, 0, False)
    ]:
        data, counts = collect(people, last=True) if key == "last" else (first, primary_counts)
        rows, groups = sample(data, k, minimum, agree)
        d = design(rows)
        pred, support = fit_all(d)
        scores = metrics(pred, d["y"], d["g"])
        gains = compare(d, pred)
        result[key] = r = dict(coverage=counts, groups=groups, scores=scores, gains=gains, support=support,
                               folds=np.bincount(d["f"], minlength=5).tolist(), orders=orders(d, pred))
        print(key, len(rows), {k: round(v, 6) for k, v in gains.items()}, flush=True)
        if key == "primary":
            r["uncertainty"] = u = checks(d, pred)
            r["criteria"] = dict(
                group_size=min(groups[x]["decisive"] for x in ("location", "vehicle")) >= 50,
                practical_gain=gains["context"] >= .01, above_zero=u["refit_2000"][0] > 0,
                beats_swap=gains["swapped"] > 0,
                both_groups=all(scores["localized"][k]["brier"] <= scores["context"][k]["brier"]
                                for k in ("early", "late")),
                conditional_shuffle=u["shuffle_fraction"] <= .05, transfer=gains["novel"] > 0)
            r["passes"] = all(r["criteria"].values())
            print(r["criteria"], r["uncertainty"], flush=True)
        for v in scores.values():
            v["location"] = v.pop("early")
            v["vehicle"] = v.pop("late")
    return result


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("content_results.json"))
    args = parser.parse_args()
    participants, source_counts = prepare(source(args.archive))
    report = dict(source=source_counts, **analyze(participants))
    args.output.write_text(json.dumps(report, indent=2, allow_nan=False)+"\n", encoding="utf-8", newline="\n")
