"""Secondary analysis of prospective motives. No individual-level output.

Python 3.12 with numpy, pandas, pyreadstat >= 1.3.9 and narwhals.
Read title-study-plan.md first. Only the explicitly selected numeric fields enter.
"""
from __future__ import annotations

import hashlib
import io
import json
import math
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd
import pyreadstat

HERE = Path(__file__).resolve().parent
URL = "https://osf.io/download/25bjf/"
DIGEST = "0221fa61a8a02dad201bb9774dee52f18d57f0f38b5b952435799e185bad9b62"
GAMES = ("Far Cry 6", "Final Fantasy XVI", "Forza Horizon 5",
         "Mass Effect 5", "Zelda BOTW II")
COUNTS = [135, 159, 46, 114, 440]
SCALES = {
    "meaning": [21, 20, 24, 22, 26, 23, 19, 17, 25],
    "absorption": [15, 5, 27, 12, 16],
    "social": [10, 7, 8, 11, 9, 6],
}
# Means and SDs, in the same title order. Reference is the paper's Table 2.
REFERENCE = {
    "meaning": ([4.1, 3.7, 4.2, 4.0, 3.1], [1.7, 1.6, 1.9, 1.5, 1.6]),
    "absorption": ([5.6, 6.3, 5.4, 6.2, 6.2], [1.0, 1.0, 1.1, .9, .9]),
    "social": ([3.8, 2.5, 4.8, 2.6, 2.2], [1.9, 1.7, 1.7, 1.6, 1.4]),
}
MODELS = ["Pooled", "Game", "Practice", "Game and practice"]


def download():
    for attempt in range(3):
        try:
            with urllib.request.urlopen(URL, timeout=80) as response:
                raw = response.read(1_300_000)
            break
        except OSError:
            if attempt == 2:
                raise
    if hashlib.sha256(raw).hexdigest() != DIGEST:
        raise ValueError("Check the OSF file version before proceeding.")
    return raw


def columns(items):
    return [f"Q19_{i}" for i in items]


def prepare(raw):
    fields = ["Game", "Q19_4"] + columns(sum(SCALES.values(), []))
    df, _ = pyreadstat.read_sav(io.BytesIO(raw), usecols=fields)
    if set(df) != set(fields) or df.shape[0] != 894:
        raise ValueError("Unexpected fields or sample size.")
    if df.groupby("Game").size().to_list() != COUNTS:
        raise ValueError("Check recruitment counts by game.")
    if not df.drop(columns="Game").apply(lambda col: col.dropna().isin(range(1, 8)).all()).all():
        raise ValueError("Responses outside the instrument range.")
    scores = pd.DataFrame({"game": df.Game.astype(int) - 1,
                           "practice": df.Q19_4, "story": df.Q19_15})
    scores["complete"] = df[columns(SCALES["social"] + SCALES["absorption"])].notna().all(axis=1)
    missing, descriptives = {}, {}
    for k, items in SCALES.items():
        x = df[columns(items)]
        missing[k] = int(x.isna().sum().sum())
        scores[k] = x.mean(axis=1, skipna=True)
        ref = np.array(REFERENCE[k]).T
        observed = scores.groupby("game")[k].agg(["mean", "std"]).values
        # Two social entries agree with a second round from 2 decimals but
        # not with rounding straight to tenths. Flag any change in this pattern.
        mismatch = np.argwhere(np.abs(observed - ref) > 0.050001).tolist()
        if mismatch != ([[1, 1], [4, 0]] if k == "social" else []):
            raise ValueError(f"Reconcile {k} with Table 2.")
        for i, j in mismatch:
            if math.floor(round(observed[i, j], 2) * 10 + 0.5) != round(ref[i, j] * 10):
                raise ValueError("Unexplained discrepancy in Table 2.")
        descriptives[k] = observed.round(4).tolist()
    missing.update({
        "practice": int(scores.practice.isna().sum()), "story": int(scores.story.isna().sum()),
        "unscored": int(scores[["absorption", "social"]].isna().any(axis=1).sum()),
        "incompleteOutcomeItems": int((~scores.complete).sum()),
    })
    return scores, descriptives, missing

def encode(scores, cuts):
    def band(x):
        return np.searchsorted(cuts, x, side="right")
    kept = scores.dropna(subset=["social", "absorption", "practice"])
    g = kept.game.to_numpy()
    p = band(kept.practice)
    y = 3 * band(kept.absorption) + band(kept.social)
    bins = np.zeros((5, 3, 9), dtype=int)
    np.add.at(bins, (g, p, y), 1)
    return bins, (g, p, y)


def score(bins, weight=20):
    # All occupants of a given cell face identical leave-one-out forecasts.
    g, p, y = np.nonzero(bins)
    frequency = bins[g, p, y]
    event = np.eye(9)[y]
    pooled = (bins.sum(axis=(0, 1)) - event) / (bins.sum() - 1)

    def blend(counts, prior):
        left = counts - event
        return (left + weight * prior) / (left.sum(axis=1, keepdims=True) + weight)

    game = blend(bins.sum(axis=1)[g], pooled)
    practice = blend(bins.sum(axis=0)[p], pooled)
    both = blend(bins[g, p], game)
    pred = np.stack((pooled, game, practice, both), axis=1)
    if pred.min() < 0 or not np.allclose(pred.sum(axis=-1), 1):
        raise ValueError("Invalid predictive distribution.")
    losses = np.square(pred - event[:, None, :]).sum(axis=2)
    by_game = np.array([np.average(losses[g == i], weights=frequency[g == i], axis=0)
                        for i in range(len(GAMES))])
    overall = np.average(losses, weights=frequency, axis=0)
    return overall, by_game, {(a, b, c): v for a, b, c, v in zip(g, p, y, pred, strict=True)}


def compare_rows(rows, expected, k):
    # Independent direct loop. Recount from remaining individual rows each time.
    g, p, y = rows
    for i in range(len(g)):
        indices = np.arange(len(y)) != i
        games, skill, answers = g[indices], p[indices], y[indices]
        pool = np.bincount(answers, minlength=9) / len(answers)

        def estimate(mask, prior):
            n = np.bincount(answers[mask], minlength=9)
            rate = n.sum() / (n.sum() + k)
            return rate * n / max(1, n.sum()) + (1 - rate) * prior

        title = estimate(games == g[i], pool)
        practice = estimate(skill == p[i], pool)
        both = estimate((games == g[i]) & (skill == p[i]), title)
        np.testing.assert_allclose(expected[g[i], p[i], y[i]], [pool, title, practice, both],
                                   atol=1e-14, rtol=0)


def contrasts(scores):
    # Positive is lower loss for the more specific model.
    a, b, c, d = scores
    return np.array([a - b, a - c, a - d, b - d])


def uncertainty(bins, k, overall):
    samples = []
    for cell in zip(*np.nonzero(bins), strict=True):
        deleted = bins.copy()
        deleted[cell] -= 1
        draw = contrasts(score(deleted, k)[0])
        samples.extend([draw] * int(bins[cell]))
    n = len(samples)
    assert n == bins.sum()
    se = np.std(samples, axis=0, ddof=0) * math.sqrt(n - 1)
    d = contrasts(overall)
    return np.stack([d, se, d - 1.959964*se, d + 1.959964*se], axis=1).round(7).tolist()


def analysis():
    scores, estimates, missing = prepare(download())
    checks = []
    scenarios = [(k, cuts, False) for cuts in [(3, 5), (4, 6)] for k in [20, 5, 80]]
    scenarios.append((20, (3, 5), True))
    for k, cuts, complete in scenarios:
        sample = scores.loc[scores.complete] if complete else scores
        bins, rows = encode(sample, cuts)
        loss, per_game, expected = score(bins, k)
        compare_rows(rows, expected, k)
        checks.append({"n": int(bins.sum()), "k": k, "cuts": cuts, "complete": complete,
                       "loss": loss.round(7).tolist(), "equal": per_game.mean(axis=0).round(7).tolist(),
                       "byGame": per_game.round(7).tolist(),
                       "contrasts": uncertainty(bins, k, loss)})
    counts, _ = encode(scores, (3, 5))
    items = np.zeros((len(GAMES), 3, 3), dtype=int)
    itemrows = scores.dropna(subset=["story", "practice"])
    np.add.at(items, (itemrows.game.to_numpy(),
                      np.digitize(itemrows.practice, [3, 5]),
                      np.digitize(itemrows.story, [3, 5])), 1)
    assert items.sum(axis=(1, 2)).tolist() == counts.sum(axis=(1, 2)).tolist() == COUNTS
    return {"titles": GAMES, "n": COUNTS, "labels": MODELS, "scales": estimates,
            "missing": missing, "motives": counts.sum(axis=1).tolist(),
            "items": items.reshape(5, 9).tolist(), "checks": checks}


if __name__ == "__main__":
    out = analysis()
    result = "window.TITLES = " + json.dumps(out, separators=(",", ":")) + ";\n"
    (HERE / "titles.js").write_text(result, encoding="utf-8", newline="\n")
    print("Verified", sum(x["n"] for x in out["checks"]), "forecasts per method.")
    print("Scale answers", out["motives"])
    print("Practice and story items", out["items"])
    for check in out["checks"]:
        print(check["cuts"], check["k"], check["n"], check["loss"], check["equal"])
    print(out["checks"][0]["byGame"])
    print(out["checks"][0]["contrasts"])
