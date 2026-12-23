"""Independent replay of both COLTAG analyses from the digest-checked v1 archive.

Uses a direct event scan and an augmented least squares system with the intercept
and unscaled features, instead of bisection and a standardized covariance solve.
"""
import csv
import io
import math
import zipfile
from collections import Counter, defaultdict
from statistics import mean

import numpy as np

import session
import sparse


def read_data(raw):
    archive = zipfile.ZipFile(io.BytesIO(raw))

    def get(name):
        (file,) = [f for f in archive.namelist() if f.endswith("/" + name + ".csv")]
        return csv.DictReader(io.TextIOWrapper(archive.open(file), encoding="utf-8-sig"))

    keys = []
    answers = defaultdict(dict)
    starts = defaultdict(list)
    actions = defaultdict(list)
    ratings = {}
    for r in get("surveys"):
        key = r["SessionID"]
        if key not in keys:
            keys.append(key)
        ts = r["Timestamp"]
        assert ts not in answers[key]
        answers[key][ts] = set([r["Emotion1"], r["Emotion2"]]) - {""}
    for r in get("clicks"):
        if r["Action"] == "pressed":
            actions[r["SessionID"]].append((r["Timestamp"], 0))
    for r in get("events"):
        key, t = r["SessionID"], r["Timestamp"]
        if r["Type"] == "survey":
            if t not in answers[key]:
                starts[key].append(t)
        elif r["Type"] in ("interaction", "plan") and r["Result"]:
            col = {"interaction": {"success": 1, "failure": 2},
                   "plan": {"success": 3, "failure": 4}}[r["Type"]][r["Result"]]
            actions[key].append((t, col))
    for r in get("minipxi"):
        ratings[r["SessionID"]] = int(r["ENJ"])

    result = []
    for key in keys:
        time_list = sorted(answers[key])
        openings = sorted(starts[key])
        # Some answers can be submitted within the prompt second. Build those intervals
        # from unmatched multiplicities instead of the descriptions in the main analysis.
        if len(openings) != len(time_list):
            all_marks = Counter(r["Timestamp"] for r in get("events")
                                if r["Type"] == "survey" and r["SessionID"] == key)
            openings = sorted((all_marks - Counter(time_list)).elements())
        assert len(openings) == len(time_list)
        bins = []
        for a, b, c in zip(time_list[:-1], openings[1:], time_list[1:], strict=True):
            assert a < b <= c
            counter = Counter(kind for stamp, kind in actions[key] if a < stamp < b)
            bins.append([counter[i] for i in range(5)])
        result.append(([answers[key][t] for t in time_list], bins, ratings.get(key)))
    return result


def build(records, word, extra):
    rows = []
    for group, (answers, bins, score) in enumerate(records):
        continuous = [list(map(math.log1p, b)) for b in bins]
        if word is None:
            if score is None:
                continue
            length = 6 if extra else len(continuous)
            covars = [mean(v) for v in zip(*continuous[:length])]
            for times in ([(0, 1, 2), (0, 3, 6), (4, 5, 6)] if extra else [range(len(answers))]):
                for w in ["engagement", "confusion", "frustration"]:
                    covars.append(mean(int(w in answers[i]) for i in times))
            rows.append([group, 0, score] + covars)
        else:
            bits = [int(word in s) for s in answers]
            for t in range(8 if extra else 4, len(bits)+1):
                past = bits[:t-1]
                covars = [math.log(t)] + continuous[t-2] + [mean(past[:3])]
                if extra:
                    covars += [mean(past[:7:3]), mean(past[4:7]), past[0], past[6]]
                rows.append([group, t, bits[t-1]] + covars + [past[-1], mean(past)])
    return np.asarray(rows, dtype=float)


def refit(rows, columns, alpha, final):
    keys, y = rows[:, 0].astype(int), rows[:, 2]
    x = np.column_stack([np.ones(len(rows)), rows[:, 3:][:, columns]])
    preds = np.zeros(len(rows))
    frequency = Counter(keys)
    for person in set(keys):
        test = keys == person
        train = x[~test]
        weight = np.array([1/frequency[k]/(len(frequency)-1) for k in keys[~test]])
        assert math.isclose(sum(weight), 1.0)
        spread = np.average((train-np.average(train, weights=weight, axis=0))**2,
                            weights=weight, axis=0)
        # In two follow-up training folds a binary feature is constant.
        # Drop that column, keeping the unpenalized intercept.
        active = np.array([True, *[np.ptp(v) != 0 for v in train[:, 1:].T]])
        train, spread = train[:, active], spread[active]
        spread[0] = 0.0
        scale = weight ** 0.5
        augmented = np.vstack((train * scale[:, None], np.diag(np.sqrt(spread * alpha))))
        target = np.concatenate((y[~test]*scale, np.zeros(len(spread))))
        coeff = np.linalg.lstsq(augmented, target, rcond=None)[0]
        preds[test] = x[test][:, active] @ coeff
    return np.clip(preds, -3 if final else 0, 3 if final else 1)


def check_window(rows, summary, forecasts, cutoff, extra):
    keep = rows[:, 1] >= cutoff
    selected = rows[keep]
    sid = selected[:, 0].astype(int)
    loss = (forecasts[keep] - selected[:, 2, None]) ** 2
    assert len(set(sid)) == summary["sessions"] and int(keep.sum()) == summary["n"]
    means = np.array([loss[sid == k].sum(axis=0) / (sid == k).sum() for k in sorted(set(sid))])
    np.testing.assert_allclose(summary["loss"], means.sum(axis=0)/len(means), atol=5.1e-9, rtol=0)
    if "rows" in summary:
        np.testing.assert_allclose(summary["rows"], loss.mean(axis=0), atol=5.1e-9, rtol=0)
    contrasts = [(1, 2, "spacing"), (3, 2, "recency")] if extra else [(2, 3, "fixed"), (2, 5, "through")]
    for a, b, k in contrasts:
        if k in summary:
            delta = means[:, a]-means[:, b]
            out = summary[k]
            counts = [sum(delta > 1e-10), sum(abs(delta) <= 1e-10), sum(delta < -1e-10)]
            assert counts == out["counts"] and abs(mean(delta)-out["delta"]) <= 5.1e-9
            np.testing.assert_allclose(out["quartiles"], np.percentile(delta, [25, 50, 75]),
                                       atol=5.1e-9, rtol=0)

def check():
    raw = session.obtain()
    records = read_data(raw)
    primary = session.sessions(raw)
    for (reports, activity, outcome), session_rows in zip(records, primary, strict=True):
        assert reports == [set(w) for w in session_rows["words"]]
        assert outcome == session_rows["rating"]
        np.testing.assert_array_equal(activity, session_rows["counts"])
    assert len(records) == 40 and sum(len(r[0]) for r in records) == 747
    assert session.describe(primary)["tableMatches"]
    checked = 0
    for extra in (False, True):
        module = sparse if extra else session
        result = module.run(primary)
        expected = (module.HERE / ("sparse.js" if extra else "session.js")).read_text(encoding="utf-8")
        assert module.format_js(result) == expected
        for word in ("engagement", "confusion", "frustration", None):
            rows = build(records, word, extra)
            end = word is None
            f = sparse.features if extra else session.design
            g, t, y, x = f(primary, word)
            np.testing.assert_allclose(np.column_stack((g, t, y, x)), rows, atol=1e-12, rtol=0)
            if end:
                groups = [[], list(range(5)), [5, 6, 7]]
                groups += [[8, 9, 10], [11, 12, 13]] if extra else [list(range(8))]
            else:
                a = [0, 1, 2, 3, 4, 5]
                if extra:
                    groups = [a] + [a + [i] for i in (6, 7, 8, 9, 10)] + [a+[11, 12]]
                else:
                    groups = [[], [0], a, a+[6], a+[7], a+[7, 8], [0, 7, 8]]
                # Flip the held-out session's current and future answers at report 8.
                # All its earlier probabilities, including the forecast at 8, must remain unchanged.
                altered = [dict(rec) for rec in primary]
                altered[0]["words"] = [vals if j < 7 else tuple(set(vals) ^ {word})
                                       for j, vals in enumerate(primary[0]["words"])]
                _, _, yy, xx = f(altered, word)
                before = (g == 0) & (t <= 8)
                assert (y[(g == 0) & (t == 8)] != yy[(g == 0) & (t == 8)]).all()
                normal = session.predict(g, y, x, groups, 0.05, (0, 1))
                changed = session.predict(g, yy, xx, groups, 0.05, (0, 1))
                np.testing.assert_array_equal(normal[before], changed[before])
            for alpha in (0.01, 0.05, 0.2):
                expected = np.column_stack([refit(rows, indices, alpha, end) for indices in groups])
                pred = session.predict(g, y, x, groups, alpha, (-3, 3) if end else (0, 1))
                np.testing.assert_allclose(pred, expected, atol=1e-10, rtol=0)
                checked += pred.size
                scores = (result if extra else result["forecasts"])[word or "enjoyment"][str(alpha)]
                if end:
                    assert len(set(g)) == scores["n"] == 32
                    for key, power in [("mae", 1), ("mse", 2)]:
                        err = np.abs(expected - y[:, None])**power
                        np.testing.assert_allclose(err.sum(axis=0)/32, scores[key], atol=5.1e-9, rtol=0)
                else:
                    check_window(rows, scores, expected, 8 if extra else 4, extra)
                    check_window(rows, scores["late"], expected, 11 if extra else 7, extra)
    print(f"Rechecked all {checked:,} forecasts, game events, answer boundaries and aggregates.")


if __name__ == "__main__":
    check()
