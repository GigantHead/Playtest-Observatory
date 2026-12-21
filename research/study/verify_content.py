"""Independent selection and regression checks for study H. No individual data written."""
import argparse
from collections import defaultdict
from hashlib import sha256
import io
import json
from pathlib import Path

import numpy as np
import pandas as pd
import content
from progress import source


def samples(raw, last):
    table = pd.read_csv(io.BytesIO(raw), dtype={"pid": str}, usecols=[
        "pid", "Time_utc", "CurrentGameMode", "CurrentJobName",
        "LastStudyPromptType", "LevelProgressionAmount", "response"])
    df = table[(table.LastStudyPromptType == "Enjoyment") & (table.CurrentGameMode == "Career")].dropna()
    df = df[df.response.between(0, 1000) & df.LevelProgressionAmount.between(0, 1)].copy()
    df["name"] = df.CurrentJobName.str.split("_").str[-1]
    df = df[df.name.isin(content.VEHICLES | content.PLACES)].copy()
    df["vehicle"] = df.name.isin(content.VEHICLES)
    df["clock"] = pd.to_datetime(df.Time_utc, format="mixed", utc=True)
    df = df.sort_values("clock").drop_duplicates(["pid", "name"], keep="last" if last else "first")
    by_code = defaultdict(list)
    for code, v, name, score, progress in df[
            ["pid", "vehicle", "name", "response", "LevelProgressionAmount"]].itertuples(index=False, name=None):
        by_code[code].append((v, name, score, progress))
    pairs = []
    counts = [0, 0, 0]
    for code, events in by_code.items():
        episode = []
        first = 0
        for k in range(3):
            end = next((i for i in range(first+1, len(events)) if events[i][0] != events[first][0]), None)
            if end is None:
                break
            a, b = events[end-1:end+1]
            v, p = (a, b) if a[0] else (b, a)
            counts[k] += 1
            episode.append(dict(v=v[1], p=p[1], later=1 if b[0] else -1, y=v[2]-p[2],
                                series=[a[2], b[2]], progress=[v[3], p[3]]))
            first = end+1
        if len(episode) == 3:
            fold = int.from_bytes(sha256(code.encode()).digest()[:4], "big") % 5
            assert len({x["p"] for x in episode} | {x["v"] for x in episode}) == 6
            pairs.append((fold, episode))
    return pairs, counts


def confirm(episodes, key, expected):
    cutoff = {"cut_1": 1, "cut_100": 100}.get(key, 50)
    data = []
    for fold, episodes3 in episodes:
        a, b, c = episodes3
        gap = (a["y"]+b["y"])/2
        if key == "consistent" and not ((a["y"] >= 50 and b["y"] >= 50)
                                        or (a["y"] <= -50 and b["y"] <= -50)):
            continue
        if abs(gap) < cutoff or not c["y"] or (key == "target_50" and abs(c["y"]) < 50):
            continue
        row = dict(fold=fold, vehicle=c["v"], place=c["p"], order=c["later"],
                   label=int(c["y"] > 0), sign=int(np.sign(gap)), continuous=np.clip(gap/100, -3, 3))
        for j, prior in enumerate((a, b)):
            row[f"v{j}"], row[f"p{j}"], row[f"order{j}"] = prior["v"], prior["p"], prior["later"]
        ratings = a["series"]+b["series"]
        row.update(mean=np.mean(ratings)/100, amplitude=np.ptp(ratings)/100, drift=(ratings[3]-ratings[0])/100)
        q, r = c["progress"]
        row.update(q=q, r=r, q2=q*q, r2=r*r)
        data.append(row)
    df = pd.DataFrame.from_records(data)
    assert np.bincount(df.fold, minlength=5).tolist() == expected["folds"]
    y = df.label.to_numpy()
    signs = df.sign.to_numpy()

    def encode(columns):
        return pd.get_dummies(df[columns], dtype=float).to_numpy(dtype=float)

    x = encode(["order", "vehicle", "place"])
    hist = np.column_stack([x, encode(["order0", "order1", "v0", "p0", "v1", "p1"])])
    progress = np.column_stack([x, df[["q", "r", "q2", "r2"]]])
    trend = np.column_stack([x, df[["mean", "amplitude", "drift"]]])
    predictions = defaultdict(lambda: np.zeros(len(y)))

    def check_fit(matrix, test, train):
        if not len(train):
            return np.full(len(test), .5)
        # Solve an augmented least-squares system with the intercept removed by centering.
        x0 = matrix[train].mean(axis=0)
        y0 = y[train].mean()
        lhs = np.vstack([matrix[train]-x0, np.sqrt(10)*np.eye(matrix.shape[1])])
        rhs = np.r_[y[train]-y0, np.zeros(matrix.shape[1])]
        beta = np.linalg.lstsq(lhs, rhs, rcond=None)[0]
        return np.clip((matrix[test]-x0) @ beta+y0, 0, 1)

    for fold in range(5):
        train = np.flatnonzero(df.fold != fold)
        test = np.flatnonzero(df.fold == fold)
        for name, a in (("context", x), ("history", hist), ("progress", progress)):
            predictions[name][test] = check_fit(a, test, train)
            label = "localized" if name == "context" else name+"_group"
            predictions[label][test] = check_fit(np.column_stack([a, signs]), test, train)
        reversed_signs = signs.copy()
        reversed_signs[test] *= -1
        predictions["swapped"][test] = check_fit(np.column_stack([x, reversed_signs]), test, train)
        predictions["rating_style"][test] = check_fit(trend, test, train)
        predictions["continuous"][test] = check_fit(np.column_stack([x, df.continuous]), test, train)
        for (v, p), sub in df.iloc[test].groupby(["vehicle", "place"]):
            t = np.flatnonzero((df.fold != fold) & (df.vehicle != v) & (df.place != p))
            ids = sub.index.to_numpy()
            predictions["novel"][ids] = check_fit(x, ids, t)
            predictions["novel_group"][ids] = check_fit(np.column_stack([x, signs]), ids, t)
        predictions["pooled"][test] = (y[train].sum()+1)/(len(train)+2)
        for s in (-1, 1):
            same = train[signs[train] == s]
            predictions["group"][test[signs[test] == s]] = (y[same].sum()+1)/(len(same)+2)
    predictions["signed_rule"] = (signs+1)/2
    predictions["chance"] = np.full(len(y), .5)
    assert set(predictions) == set(expected["scores"])
    for method, estimate in predictions.items():
        for group, mask in (("all", signs != 0), ("location", signs == -1), ("vehicle", signs == 1)):
            s = expected["scores"][method][group]
            assert s["n"] == mask.sum()
            np.testing.assert_allclose([np.mean(estimate[mask]), np.mean((estimate[mask]-y[mask])**2)],
                                       [s["mean_prediction"], s["brier"]], atol=1e-11, rtol=0)
            ties = np.isclose(estimate, .5, atol=1e-12, rtol=0)
            acc = np.mean(np.where(ties, .5, (estimate > .5) == y)[mask])
            np.testing.assert_allclose(acc, s["accuracy"], atol=1e-11, rtol=0)
    return len(data)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--results", type=Path, default=Path(__file__).with_name("content_results.json"))
    args = parser.parse_args()
    raw = source(args.archive)
    report = json.loads(args.results.read_text(encoding="utf-8"))
    for last in (False, True):
        episodes, counts = samples(raw, last)
        for key, result in report.items():
            if key == "source" or (key == "last") != last:
                continue
            assert counts == [result["coverage"][f"pair_{i}"] for i in range(1, 4)]
            print(key, confirm(episodes, key, result), "verified", flush=True)
