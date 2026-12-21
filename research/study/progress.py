"""Predict which of two in-game enjoyment ratings will be higher. See progress-plan.md."""
from argparse import ArgumentParser
from collections import Counter, defaultdict
import csv
from datetime import datetime
from hashlib import sha256
import io
import json
from pathlib import Path
import struct
import zipfile
import zlib

import numpy as np

# Original public CC0 table in the cleaned archive. No player files are written to disk.
URL = "https://osf.io/download/j48qf/"
ENTRY = "data/study_prompt_answered.csv"
HASH = "e1187a1b2a11b8e40224e8f963dcbed8f6fabf8365183725670d6b27b1ea1d39"
SEED = 221207


def source(archive=None):
    if archive:
        with zipfile.ZipFile(archive) as z:
            if z.getinfo(ENTRY).file_size != 127820614:
                raise ValueError("Check the OSF archive version.")
            body = z.read(ENTRY)
    else:
        # This precise byte range contains a single ZIP entry. Validate the decompressed bytes.
        first, end = 527739484, 549847826
        raw = read_range(first, end)
        namesize, extra = struct.unpack_from("<HH", raw, 26)
        if raw[:4] != b"PK\x03\x04" or raw[30:30 + namesize] != ENTRY.encode():
            raise ValueError("Unexpected OSF ZIP entry.")
        stream = zlib.decompressobj(-15)
        body = stream.decompress(raw[30 + namesize + extra:], 127820615)
        if not stream.eof:
            raise ValueError("Incomplete prompt table.")
    if sha256(body).hexdigest() != HASH:
        raise ValueError("Public data release changed. Check OSF before proceeding.")
    return body


def read_range(start, stop):
    # Require the correct size, range and status. A local archive is also supported.
    from urllib.request import Request, urlopen
    req = Request(URL, headers={"Range": f"bytes={start}-{stop-1}",
                                "User-Agent": "Playtest Observatory public source check"})
    with urlopen(req, timeout=90) as r:
        if r.status != 206 or r.headers["Content-Range"] != f"bytes {start}-{stop-1}/838310437":
            raise ValueError("Use --archive with the original OSF data.zip. Range read unavailable.")
        b = r.read(stop-start+1)
        if len(b) != stop-start:
            raise ValueError("Incomplete range.")
        return b


def prepare(raw):
    people = defaultdict(list)
    codes = set()
    n = Counter()
    for r in csv.DictReader(io.TextIOWrapper(io.BytesIO(raw), encoding="utf-8-sig", newline="")):
        if r["LastStudyPromptType"] != "Enjoyment":
            continue
        n["enjoyment_prompts"] += 1
        codes.add(r["pid"])
        if r["CurrentGameMode"] != "Career":
            continue
        n["career"] += 1
        if not r["response"]:
            n["no_answer"] += 1
            continue
        if not all(r[k] for k in ("pid", "CurrentJobName", "Time_utc", "LevelProgressionAmount")):
            n["missing_fields"] += 1
            continue
        p, y = float(r["LevelProgressionAmount"]), float(r["response"])
        if not (0 <= p <= 1 and 0 <= y <= 1000):
            n["invalid"] += 1
            continue
        n["eligible"] += 1
        n["at_zero"] += int(y == 0)
        n["at_one"] += int(y == 1)
        n["at_ceiling"] += int(y == 1000)
        people[r["pid"]].append((datetime.fromisoformat(r["Time_utc"]), r["CurrentJobName"], p, y))
    n["players_prompted"] = len(codes)
    n["career_with_answers"] = len(people)
    assert n["enjoyment_prompts"] == 154152 and len(codes) == 8522
    for observations in people.values():
        observations.sort()
        assert len({r[0] for r in observations}) == len(observations)
    return people, dict(n)


def pairs(observations, low, high):
    # A job's first eligible early observation and first late rating after it.
    seen, paired = {}, set()
    early = {}
    chosen = []
    for t, job, p, y in observations:
        if job in paired:
            continue
        if job not in seen:
            if p >= high:
                paired.add(job)
                continue
            seen[job] = t
        if p < low:
            early.setdefault(job, y)
        elif p >= high and job in early:
            paired.add(job)
            if not chosen or seen[job] > chosen[-1][1]:
                chosen.append((job, t, early[job], y))
                if len(chosen) == 3:
                    break
    return chosen


def panel(people, low=.4, high=.6):
    cases = []
    counts = [0]*4
    for person, observations in sorted(people.items()):
        found = pairs(observations, low, high)
        counts[len(found)] += 1
        if len(found) < 2:
            continue
        fold = int(sha256(person.encode()).hexdigest()[:8], 16) % 5
        jobs, changes = [], []
        for job, _, a, b in found:
            jobs.append(job)
            changes.append(b-a)
        cases.append((fold, jobs, changes, [(a, b) for _, _, a, b in found]))
    return cases, [sum(counts[i:]) for i in range(4)]


def designate(changes, cutoff):
    if max(changes[:2]) <= -cutoff:
        return 0
    if min(changes[:2]) >= cutoff:
        return 1
    return 2


def split(cases, cutoff=50, minimum=0):
    pools = [[], [], []]
    for row in cases:
        pools[designate(row[2], cutoff)].append(row)
    summary, observed = {}, []
    for group, rows in enumerate(pools):
        complete = [r for r in rows if len(r[1]) == 3]
        change = np.array([r[2][2] for r in complete])
        decisive = (change != 0) & (abs(change) >= minimum)
        early, late = np.array([r[3][2] for r in complete]).T
        summary[("early", "late", "mixed")[group]] = dict(
            previous=len(rows), third=len(complete), decisive=int(decisive.sum()),
            later_higher=int((change[decisive] > 0).sum()),
            later_share=float((change[decisive] > 0).mean()), ties=int((change == 0).sum()),
            within_50=int((abs(change) <= 50).sum()), mean_change=float(change.mean()),
            median_change=float(np.median(change)), mean_pair=[float(early.mean()), float(late.mean())],
            ceiling_pair=[int((early == 1000).sum()), int((late == 1000).sum())],
            at_most_one_pair=[int((early <= 1).sum()), int((late <= 1).sum())],
            jobs=len({r[1][2] for r in complete}),
            earlier_job_pairs=len({tuple(r[1][:2]) for r in complete}))
        if group < 2:
            observed += [(r[0], r[1][2], group, int(r[2][2] > 0), r[1][:2])
                         for r, keep in zip(complete, decisive) if keep]
    inputs = unpack(observed)
    return summary, inputs, observed


def unpack(observed):
    fold, name, group, later, _ = zip(*observed)
    return np.array(fold), np.unique(name, return_inverse=True)[1], np.array(group), np.array(later)


def predict(fold, job, group, y, weights=None):
    """All estimates exclude the entire test fold. Repeats in the bootstrap keep their fold."""
    if weights is None:
        weights = np.ones(len(y))
    jobs = int(job.max())+1

    def out_of_fold(level, count):
        def tally(w):
            total = np.bincount(level, weights=w, minlength=count)
            same_fold = np.bincount(fold*count+level, weights=w, minlength=5*count)
            return total[None, :] - same_fold.reshape(5, count)
        return tally(weights), tally(weights*y)

    n, s = out_of_fold(np.zeros_like(group), 1)
    ng, sg = out_of_fold(group, 2)
    nj, sj = out_of_fold(job, jobs)
    nb, sb = out_of_fold(job*2+group, 2*jobs)
    whole = (s[fold, 0]+1)/(n[fold, 0]+2)
    by_job = (sj[fold, job]+10*whole)/(nj[fold, job]+10)
    by_group = (sg[fold, group]+1)/(ng[fold, group]+2)
    cell = job*2+group
    other_cell = job*2+1-group
    localized = (sb[fold, cell]+10*by_job)/(nb[fold, cell]+10)
    swapped = (sb[fold, other_cell]+10*by_job)/(nb[fold, other_cell]+10)
    # Remove all occurrences of the same third job, even in other folds.
    remaining = (s[fold, 0]-sj[fold, job]+1)/(n[fold, 0]-nj[fold, job]+2)
    remaining_group = (sg[fold, group]-sb[fold, cell]+1)/(ng[fold, group]-nb[fold, cell]+2)
    return dict(chance=np.full(len(y), .5), pooled=whole, group=by_group,
                content=by_job, localized=localized, swapped=swapped,
                new_job_pooled=remaining, new_job_group=remaining_group)


def metrics(p, y, g):
    result = {}
    for key, v in p.items():
        assert 0 <= v.min() <= v.max() <= 1
        err = (v-y)**2
        acc = ((v > .5) == y).astype(float)
        acc[v == .5] = .5
        result[key] = {}
        for label, mask in (("all", g < 2), ("early", g == 0), ("late", g == 1)):
            result[key][label] = dict(
                brier=float(err[mask].mean()), accuracy=float(acc[mask].mean()),
                mean_prediction=float(v[mask].mean()), n=int(mask.sum()))
        result[key]["balanced"] = {k: (result[key]["early"][k]+result[key]["late"][k])/2
                                   for k in ("brier", "accuracy")}
    return result


def gains(p, y):
    sq = {name: (values-y)**2 for name, values in p.items()}
    return np.column_stack([sq["content"]-sq["localized"], sq["swapped"]-sq["localized"],
                            sq["new_job_pooled"]-sq["new_job_group"]])


def gain_summary(values):
    return {key: float(v) for key, v in zip(("content", "swapped", "new_job"), values)}


def intervals(values):
    return [gain_summary(row) for row in np.quantile(values, [.025, .975], axis=0)]


def uncertainty(f, j, g, y):
    pred = predict(f, j, g, y)
    rng = np.random.default_rng(SEED)
    fixed = gains(pred, y)
    draws = []
    refit = []
    shares = []
    n = len(y)
    for index in range(5000):
        ix = rng.integers(n, size=n)
        draws.append(fixed[ix].mean(0))
        shares.append(y[ix][g[ix] == 1].mean()-y[ix][g[ix] == 0].mean())
        if index < 2000:
            weights = np.bincount(ix, minlength=n)
            new = predict(f, j, g, y, weights)
            refit.append(gains(new, y)[ix].mean(0))
    jobs = [np.flatnonzero(j == x) for x in np.unique(j)]
    observed = fixed[:, 0].mean()
    tail = 0
    for _ in range(5000):
        labels = g.copy()
        for idx in jobs:
            labels[idx] = rng.permutation(g[idx])
        new = predict(f, j, labels, y)
        tail += int(gains(new, y)[:, 0].mean() >= observed-1e-12)
    return dict(fixed_5000=intervals(draws), refit_2000=intervals(refit),
                raw_gap=float(y[g == 1].mean()-y[g == 0].mean()),
                raw_gap_fixed=np.quantile(shares, [.025, .975]).tolist(),
                shuffle_tail=tail, shuffle_draws=5000, shuffle_fraction=(tail+1)/5001)


def overlap(group, records):
    def compare(values):
        a, b = [Counter(v for v, k in zip(values, group) if k == label) for label in (0, 1)]
        shared = set(a) & set(b)
        size = [sum(a.values()), sum(b.values())]
        common = sum(min(a[j]/size[0], b[j]/size[1]) for j in shared)
        return dict(identities=len(a | b), shared=len(shared), shared_mass=common,
                    represented=[sum(d[j] for j in shared) for d in (a, b)])
    return dict(history=compare([tuple(r[4]) for r in records]), target=compare([r[1] for r in records]))


def evaluate(people, totals):
    result = {"source": totals}
    definitions = {
        "primary": (.4, .6, 50, 0), "quarters": (.25, .75, 50, 0), "halves": (.5, .5, 50, 0),
        "history_1": (.4, .6, 1, 0), "history_100": (.4, .6, 100, 0), "target_50": (.4, .6, 50, 50)}
    for name, (lo, hi, k, minimum) in definitions.items():
        cases, coverage = panel(people, lo, hi)
        groups, inputs, rows = split(cases, k, minimum)
        f, j, g, y = inputs
        fits = predict(*inputs)
        scores = metrics(fits, y, g)
        estimates = gain_summary(gains(fits, y).mean(0))
        report = dict(cuts=[lo, hi], threshold=k, minimum=minimum, at_least_pairs=coverage,
                      groups=groups, scores=scores, gains=estimates, composition=overlap(g, rows),
                      folds=np.bincount(f, minlength=5).tolist())
        if name == "primary":
            u = uncertainty(*inputs)
            report["uncertainty"] = u
            report["criteria"] = dict(
                group_size=all(groups[v]["decisive"] >= 50 for v in ("early", "late")),
                practical_gain=estimates["content"] >= .01,
                above_zero=u["refit_2000"][0]["content"] > 0,
                beats_swap=estimates["swapped"] > 0,
                both_groups=all(scores["localized"][v]["brier"] <= scores["content"][v]["brier"]
                                for v in ("early", "late")),
                conditional_shuffle=u["shuffle_fraction"] <= .05)
            report["passes"] = all(report["criteria"].values())
        result[name] = report
    return result


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Path to the original data.zip from OSF")
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("progress_results.json"))
    args = parser.parse_args()
    report = evaluate(*prepare(source(args.archive)))
    args.output.write_text(json.dumps(report, indent=2, allow_nan=False)+"\n", encoding="utf-8", newline="\n")
    print("Valid career enjoyment ratings", report["source"]["eligible"])
    for label, section in report.items():
        if label == "source":
            continue
        print(label, "decisive", sum(section["folds"]), "improvement", section["gains"])
    print(report["primary"]["criteria"], report["primary"]["uncertainty"])
