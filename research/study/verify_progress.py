"""Rebuild study G selections in pandas and check the forecasts by explicit training masks."""
import argparse
from hashlib import sha256
import io
import json
from pathlib import Path

import numpy as np
import pandas as pd
import progress


def independent(raw, expected):
    table = pd.read_csv(io.BytesIO(raw), dtype={"pid": str}, usecols=[
        "pid", "Time_utc", "CurrentGameMode", "CurrentJobName",
        "LastStudyPromptType", "LevelProgressionAmount", "response"])
    df = table[(table.LastStudyPromptType == "Enjoyment") & (table.CurrentGameMode == "Career")].dropna()
    df = df[df.response.between(0, 1000) & df.LevelProgressionAmount.between(0, 1)].copy()
    df["clock"] = pd.to_datetime(df.Time_utc, format="mixed", utc=True)
    df = df.sort_values("clock")
    assert len(df) == expected["source"]["eligible"]
    vs = ["pid", "CurrentJobName"]
    records = {}
    for label, report in expected.items():
        if label == "source":
            continue
        a, b = report["cuts"]
        dates = df.drop_duplicates(vs)
        dates = dates[dates.LevelProgressionAmount < b][vs+["clock"]]
        anchors = df[df.LevelProgressionAmount < a].drop_duplicates(vs)
        late = df[df.LevelProgressionAmount >= b].merge(anchors[vs+["clock", "response"]], on=vs)
        late = late[late.clock_x > late.clock_y].sort_values("clock_x").drop_duplicates(vs)
        selected = late.merge(dates, on=vs).sort_values("clock_x")
        selected["diff"] = selected.response_x - selected.response_y
        k = report["threshold"]
        m = report["minimum"]
        rows, reached = [], []
        for i in range(3):
            first = selected.drop_duplicates("pid").set_index("pid")
            reached.append(len(first))
            rows.append(first[["diff", "CurrentJobName"]].add_suffix(str(i)))
            selected = selected[selected.clock > selected.pid.map(first.clock_x)]
        assert reached == report["at_least_pairs"][1:]
        design = pd.concat(rows, axis=1, join="inner")
        group = np.where((design.diff0 >= k) & (design.diff1 >= k), 1,
                         np.where((design.diff0 <= -k) & (design.diff1 <= -k), 0, 2))
        design["group"] = group
        for j, key in enumerate(("early", "late", "mixed")):
            s = design[group == j].diff2
            info = report["groups"][key]
            assert (len(s), int((s == 0).sum()), int(((s > 0) & (s >= m)).sum())) == (
                info["third"], info["ties"], info["later_higher"])
            np.testing.assert_allclose(s.mean(), info["mean_change"], rtol=1e-10)
        sample = design[(group < 2) & (design.diff2 != 0) & (abs(design.diff2) >= m)]
        y = (sample.diff2 > 0).to_numpy().astype(float)
        g = sample.group.to_numpy()
        jobs = sample.CurrentJobName2.to_numpy()
        f = np.array([int.from_bytes(sha256(p.encode()).digest()[:4], "big") % 5 for p in sample.index])
        assert np.bincount(f, minlength=5).tolist() == report["folds"]
        estimates = []
        for i in range(len(y)):
            train = f != f[i]
            same_job = jobs == jobs[i]
            like = g == g[i]

            def rate(mask, prior=.5, strength=2):
                return (y[mask].sum() + prior*strength)/(mask.sum()+strength)

            pooled = rate(train)
            baseline = rate(train & same_job, pooled, 10)
            estimates.append([.5, pooled, rate(train & like), baseline,
                              rate(train & same_job & like, baseline, 10),
                              rate(train & same_job & ~like, baseline, 10),
                              rate(train & ~same_job), rate(train & ~same_job & like)])
        for i, method in enumerate(["chance", "pooled", "group", "content", "localized", "swapped",
                                    "new_job_pooled", "new_job_group"]):
            v = np.asarray(estimates)[:, i]
            for col, mask in (("all", g < 2), ("early", g == 0), ("late", g == 1)):
                x = report["scores"][method][col]
                correct = np.sign((v-.5)*(y-.5))*.5+.5
                assert x["n"] == mask.sum()
                np.testing.assert_allclose([v[mask].mean(), ((v[mask]-y[mask])**2).mean(), correct[mask].mean()],
                                           [x["mean_prediction"], x["brier"], x["accuracy"]], rtol=1e-11)
        if label == "primary":
            # Check bootstrap weights against physically replicating the same folds.
            rng = np.random.default_rng(117)
            job_codes = np.unique(jobs, return_inverse=True)[1]
            for _ in range(10):
                ix = rng.integers(len(y), size=len(y))
                p = progress.predict(f, job_codes, g, y, np.bincount(ix, minlength=len(y)))
                q = progress.predict(f[ix], job_codes[ix], g[ix], y[ix])
                for key in p:
                    np.testing.assert_allclose(p[key][ix], q[key], atol=1e-12)
        records[label] = len(y)
    return records


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--results", type=Path, default=Path(__file__).with_name("progress_results.json"))
    args = parser.parse_args()
    expected = json.loads(args.results.read_text(encoding="utf-8"))
    print("Confirmed participant counts and all model scores", independent(progress.source(args.archive), expected))
