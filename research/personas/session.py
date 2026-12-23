"""Reconstruct session.js. Python 3.10+ and NumPy. Keep study records in memory."""
import bisect
import csv
import hashlib
import io
import json
import urllib.request
import zipfile
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

import numpy as np

URL = "https://zenodo.org/records/17723526/files/TVolden/coltag-data-v1.zip?download=1"
SHA = "636f3382adbfdd7946eb65c50d417bac379aaaa0f7e8548d8c52622f692e5fd7"
HERE = Path(__file__).resolve().parent
WORDS = ("engagement", "confusion", "frustration")
PENALTIES = (0.05, 0.01, 0.2)
# 0..5 = progress and counts, 6..8 = first three, last and running fraction
MODELS = [[], [0], list(range(6)), list(range(7)), [*range(6), 7],
          [*range(6), 7, 8], [0, 7, 8]]
FINAL = [[], list(range(5)), [5, 6, 7], list(range(8))]


def obtain():
    for attempt in range(3):
        try:
            with urllib.request.urlopen(URL, timeout=60) as res:
                raw = res.read(300_000)
            break
        except OSError:
            if attempt == 2:
                raise
    if hashlib.sha256(raw).hexdigest() != SHA:
        raise ValueError("Check Zenodo v1 before using a changed source.")
    return raw


def time_value(row):
    return datetime.fromisoformat(row["Timestamp"])


def label(kind, result):
    if kind in ("interaction", "plan") and result in ("success", "failure"):
        return 1 + 2 * (kind == "plan") + (result == "failure")
    return None


def sessions(raw):
    archive = zipfile.ZipFile(io.BytesIO(raw))

    def rows(name, num):
        data = archive.read("TVolden-coltag-data-4c594ca/data/" + name + ".csv")
        items = list(csv.DictReader(io.StringIO(data.decode("utf-8-sig"))))
        if len(items) != num:
            raise ValueError(f"Unexpected length for {name}.")
        return items

    rec = defaultdict(lambda: {"marks": [], "answers": [], "activity": [],
                               "rating": None, "end": None})
    for row in rows("surveys", 747):
        words = tuple(x for x in [row["Emotion1"], row["Emotion2"]] if x)
        if not (1 <= len(words) <= 2 and len(set(words)) == len(words)
                and set(words) <= {*WORDS, "neutral", "boredom"}):
            raise ValueError("Revisit affect labels.")
        rec[row["SessionID"]]["answers"].append((time_value(row), tuple(sorted(words))))
    for row in rows("events", 4078):
        item = rec[row["SessionID"]]
        k = label(row["Type"], row["Result"])
        if k is not None:
            item["activity"].append((time_value(row), k))
        if row["Type"] == "survey":
            submit = row["Description"].startswith("Survey submitted by")
            item["marks"].append((time_value(row), submit))
    for row in rows("clicks", 28660):
        if row["Action"] == "pressed":
            rec[row["SessionID"]]["activity"].append((time_value(row), 0))
    for row in rows("minipxi", 32):
        item = rec[row["SessionID"]]
        if item["rating"] is not None:
            raise ValueError("Repeated final answer.")
        item["rating"] = int(row["ENJ"])
        item["end"] = time_value(row)
        if not -3 <= item["rating"] <= 3:
            raise ValueError("Rating out of range.")
    if len(rec) != 40:
        raise ValueError("Unexpected number of sessions.")
    out = []
    for item in rec.values():
        marks, ans = sorted(item["marks"]), sorted(item["answers"])
        n = len(ans)
        if (n < 4 or len(marks) != 2*n or len({t for t, _ in ans}) != n
                or any(s or marks[2*j+1] != (ans[j][0], True)
                       for j, (_, s) in enumerate(marks[::2]))):
            raise ValueError("Unmatched survey events.")
        if item["end"] and ans[-1][0] >= item["end"]:
            raise ValueError("Final rating was not last.")
        times = [[t for t, f in sorted(item["activity"]) if f == k] for k in range(5)]
        steps, gaps = [], []
        for j in range(1, n):
            start, stop = ans[j-1][0], marks[2*j][0]
            if start >= stop:
                raise ValueError("Empty time interval.")
            gaps.append(int((stop - start).total_seconds()))
            steps.append([bisect.bisect_left(ts, stop) - bisect.bisect_right(ts, start)
                          for ts in times])
        out.append({"words": [w for t, w in ans], "counts": np.array(steps),
                    "gaps": gaps, "rating": item["rating"]})
    return out


def describe(data):
    groups = [s["words"] for s in data]
    reports = [r for g in groups for r in g]
    combos = Counter(reports)
    counts = {}
    for r, n in combos.items():
        counts[" + ".join(r)] = [n, sum(r in g for g in groups)]
    reduced = [[tuple(x for x in r if x != "neutral") or ("neutral",) for r in g]
               for g in groups]
    compact = {" + ".join(r): [sum(g.count(r) for g in reduced), sum(r in g for g in reduced)]
               for r in set(r for g in reduced for r in g)}
    expected = {"confusion": [226, 38], "engagement": [175, 34],
                "confusion + frustration": [63, 15], "confusion + engagement": [97, 25],
                "neutral": [79, 22], "frustration": [49, 18], "boredom": [11, 5],
                "engagement + frustration": [28, 13], "boredom + confusion": [14, 8],
                "boredom + frustration": [4, 3], "boredom + engagement": [1, 1]}
    variation = {}
    for w in (*WORDS, "boredom", "neutral"):
        k = [sum(w in r for r in g) for g in groups]
        transitions = Counter(2*int(w in a) + int(w in b)
                              for g in groups for a, b in zip(g, g[1:]))
        variation[w] = dict(total=sum(k), any=sum(x > 0 for x in k),
                            mixed=sum(0 < x < len(g) for x, g in zip(k, groups, strict=True)),
                            transitions=[transitions[i] for i in range(4)])
    gaps = [t for s in data for t in s["gaps"]]
    return dict(sessions=len(groups), reports=len(reports), final=sum(s["rating"] is not None for s in data),
                gap=[min(gaps), int(np.median(gaps)), max(gaps)], at30=gaps.count(30),
                lengths=[min(map(len, groups)), float(np.median(list(map(len, groups)))), max(map(len, groups))],
                raw=counts, collapsed=compact, tableMatches=(compact == expected),
                variation=variation, two=sum(len(r) == 2 for r in reports))


def design(data, word):
    rows = []
    for i, s in enumerate(data):
        act = np.log1p(s["counts"])
        if word is None:
            if s["rating"] is not None:
                rates = [np.mean([w in r for r in s["words"]]) for w in WORDS]
                rows.append([i, 0, s["rating"], *act.mean(axis=0), *rates])
            continue
        chooses = np.array([int(word in r) for r in s["words"]])
        for j in range(3, len(chooses)):
            rows.append([i, j+1, chooses[j], np.log(j+1), *act[j-1],
                         chooses[:3].mean(), chooses[j-1], chooses[:j].mean()])
    rows = np.array(rows, dtype=float)
    return rows[:, 0].astype(int), rows[:, 1], rows[:, 2], rows[:, 3:]

def predict(g, y, x, models, penalty, bounds):
    output = np.full((len(g), len(models)), np.nan)
    weights = 1.0 / np.bincount(g)[g]
    for hold in np.unique(g):
        test = g == hold
        w = weights[~test]
        w = w / w.sum()
        yt, xt = y[~test], x[~test]
        ym = w @ yt
        center = w @ xt
        sd = np.sqrt(w @ ((xt - center)**2))
        sd[sd < 1e-12] = 1
        z = (xt - center) / sd
        z_out = (x[test] - center) / sd
        cov = z.T @ (z * w[:, None]) + penalty*np.eye(z.shape[1])
        corr = z.T @ ((yt - ym)*w)
        for j, cols in enumerate(models):
            p = ym
            if cols:
                coeff = np.linalg.solve(cov[np.ix_(cols, cols)], corr[cols])
                p = ym + z_out[:, cols] @ coeff
            output[test, j] = np.clip(p, *bounds)
    if not np.isfinite(output).all():
        raise ValueError("Bad forecast.")
    return output


def stats(array):
    return np.round(np.asarray(array, dtype=float), 8).tolist()


def difference(values):
    return {"delta": stats(values.mean()), "quartiles": stats(np.quantile(values, [0.25, 0.5, 0.75])),
            "counts": [int((values > 1e-10).sum()), int((abs(values) <= 1e-10).sum()),
                       int((values < -1e-10).sum())]}


def summarize(g, t, y, pred, end):
    error = (pred - y[:, None])**2
    if end:
        return dict(n=len(g), mae=stats(abs(pred-y[:, None]).mean(axis=0)),
                    mse=stats(error.mean(axis=0)))
    sids = np.unique(g)
    by_session = np.array([error[g == i].mean(axis=0) for i in sids])
    late = np.array([error[(g == i) & (t >= 7)].mean(axis=0) for i in np.unique(g[t >= 7])])
    return dict(n=len(g), sessions=len(sids), loss=stats(by_session.mean(axis=0)),
                rows=stats(error.mean(axis=0)), through=difference(by_session[:, 2] - by_session[:, 5]),
                fixed=difference(by_session[:, 2] - by_session[:, 3]),
                late=dict(n=int((t >= 7).sum()), sessions=len(late), loss=stats(late.mean(axis=0)),
                          fixed=difference(late[:, 2] - late[:, 3])))


def run(data):
    results = describe(data)
    results["forecasts"] = {}
    for word in (*WORDS, None):
        g, t, y, x = design(data, word)
        end = word is None
        models, bounds = (FINAL, (-3, 3)) if end else (MODELS, (0, 1))
        estimates = {}
        for penalty in PENALTIES:
            pred = predict(g, y, x, models, penalty, bounds)
            estimates[str(penalty)] = summarize(g, t, y, pred, end)
        results["forecasts"][word or "enjoyment"] = estimates
    return results


def format_js(results):
    return "window.SESSIONS = " + json.dumps(
        results, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
    ) + ";\n"


if __name__ == "__main__":
    analysis = run(sessions(obtain()))
    (HERE / "session.js").write_text(format_js(analysis), encoding="utf-8", newline="\n")
    print(analysis["sessions"], analysis["reports"], analysis["gap"], analysis["tableMatches"])
    print(analysis["variation"])
    for name, values in analysis["forecasts"].items():
        print(name, values["0.05"])
