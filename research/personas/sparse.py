"""Mask prompts to compare equal-budget schedules. See sparse-plan.md."""
from pathlib import Path
import json

import numpy as np

from session import (WORDS, PENALTIES, difference, obtain, predict, sessions,
                     stats, summarize)

HERE = Path(__file__).resolve().parent
SCHEDULES = [[1, 2, 3], [1, 4, 7], [5, 6, 7], [1], [7]]
ACT = list(range(6))
MODELS = [ACT] + [ACT + [i+6] for i in range(5)] + [ACT + [11, 12]]
FINALS = [[], list(range(5)), [5, 6, 7], [8, 9, 10], [11, 12, 13]]


def features(data, word):
    rows = []
    for i, s in enumerate(data):
        act = np.log1p(s["counts"])
        if word is None:
            if s["rating"] is not None:
                start = act[:6].mean(axis=0)
                rates = [np.mean([w in s["words"][t-1] for t in sched])
                         for sched in SCHEDULES[:3] for w in WORDS]
                rows.append([i, 0, s["rating"], *start, *rates])
            continue
        present = np.array([int(word in r) for r in s["words"]])
        fixed = [present[np.array(idx)-1].mean() for idx in SCHEDULES]
        for j in range(7, len(present)):
            rows.append([i, j+1, present[j], np.log(j+1), *act[j-1],
                         *fixed, present[j-1], present[:j].mean()])
    r = np.array(rows, dtype=float)
    return r[:, 0].astype(int), r[:, 1], r[:, 2], r[:, 3:]


def score(g, t, y, pred, since):
    err = (pred-y[:, None])**2
    keep = (t >= since)
    groups = np.unique(g[keep])
    loss = np.array([err[keep & (g == i)].mean(axis=0) for i in groups])
    return {"n": int(keep.sum()), "sessions": len(groups), "loss": stats(loss.mean(axis=0)),
            "spacing": difference(loss[:, 1]-loss[:, 2]),
            "recency": difference(loss[:, 3]-loss[:, 2])}


def run(data):
    results = {}
    for w in (*WORDS, None):
        g, t, y, x = features(data, w)
        values = {}
        for penalty in PENALTIES:
            if w is None:
                pred = predict(g, y, x, FINALS, penalty, (-3, 3))
                entry = summarize(g, t, y, pred, True)
            else:
                pred = predict(g, y, x, MODELS, penalty, (0, 1))
                entry = score(g, t, y, pred, 8)
                entry["late"] = score(g, t, y, pred, 11)
            values[str(penalty)] = entry
        results[w or "enjoyment"] = values
    return results


def format_js(result):
    return "window.SPARSE = " + json.dumps(
        result, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
    ) + ";\n"


if __name__ == "__main__":
    results = run(sessions(obtain()))
    (HERE / "sparse.js").write_text(format_js(results), encoding="utf-8", newline="\n")
    for key in results:
        print(key, results[key]["0.05"])
