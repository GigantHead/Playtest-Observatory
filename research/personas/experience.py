"""Aggregate the published IRW v85_0 PXI file in memory. Standard library only.

Research design, exclusions and scope are in experience-plan.md.
Original study: Perrig et al., 2024, https://doi.org/10.17605/OSF.IO/8XUHR
Item Response Warehouse standardized table under CC BY 4.0.
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import statistics
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
URL = ("https://redivis.com/api/v1/tables/datapages.item_response_warehouse:"
       "v85_0.FIVPEI_Perrig_2023_PXI/rows?format=csv")
HASH = "9b61baf017c68f2c84385180e1896101f8a809bed85dadfb496061600ca77e64"
PAPER = {"meaning": 1.39, "curiosity": 1.71, "mastery": 1.74,
         "autonomy": 1.68, "immersion": 1.50, "progress": 1.90,
         "appeal": 2.20, "challenge": 1.60, "control": 2.10,
         "goals": 2.40, "enjoyment": 2.41}
N = 1551
DELETE = 33


def get_data():
    for attempt in range(3):
        try:
            with urllib.request.urlopen(URL, timeout=80) as reply:
                raw = reply.read(2_000_000)
            break
        except OSError:
            if attempt == 2:
                raise
    if hashlib.sha256(raw).hexdigest() != HASH:
        raise ValueError("Confirm the ordered CSV and warehouse version before recomputing.")
    answers = defaultdict(dict)
    for r in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
        k, name, value = r["id"], r["item"], int(r["resp"])
        if not k or name in answers[k] or not 1 <= value <= 7:
            raise ValueError("Unexpected item, value or identifier.")
        answers[k][name] = value - 4
    required = {f"PXI_{scale}_{item}" for scale in PAPER for item in range(1, 4)}
    if len(answers) != N or any(set(row) != required for row in answers.values()):
        raise ValueError("Check the number and completeness of questionnaires.")
    # Integer sums over three questions keep all cutoff comparisons exact.
    return {s: [sum(row[f"PXI_{s}_{i}"] for i in range(1, 4))
                for row in answers.values()] for s in PAPER}


def extremes(k, n, total=N, m=DELETE):
    """Bounds over m arbitrary deletions, conditional on at least one remaining."""
    if not 0 <= k <= n <= total or not 0 <= m < total:
        raise ValueError("Impossible counts.")
    if n == 0:
        return None
    def min_share(events):
        lost = min(events, m, n-1)
        others = max(0, m-lost-(total-n))
        return (events-lost)/(n-lost-others)
    lower, upper = min_share(k), 1-min_share(n-k)
    values = [(k-e)/(n-e-f) for e in range(min(m, k)+1)
              for f in range(min(m-e, n-k)+1)
              if 0 <= m-e-f <= total-n and n-e-f > 0]
    assert abs(min(values)-lower) < 1e-12 and abs(max(values)-upper) < 1e-12
    return {"k": k, "n": n, "share": round(k/n, 7),
            "lo": round(lower, 7), "hi": round(upper, 7), "canVanish": n <= m}


def describe(scores):
    report = {}
    for name, vals in scores.items():
        x = sorted(v / 3 for v in vals)
        a, b = statistics.mean(x[:-DELETE]), statistics.mean(x[DELETE:])
        report[name] = {"mean": round(statistics.mean(x), 6), "sd": round(statistics.stdev(x), 6),
                        "paper": PAPER[name], "minMean": round(a, 6), "maxMean": round(b, 6),
                        "feasible": a-.005 <= PAPER[name] <= b+.005}
    return report


def band(v):
    return int(v >= 3) + int(v >= 6)


def tables(scores):
    out = {}
    for name in PAPER:
        if name == "enjoyment":
            continue
        freq = Counter(3*band(x)+band(y) for x, y in zip(scores[name], scores["enjoyment"], strict=True))
        m = [freq[i] for i in range(9)]
        assert sum(m) == N
        out[name] = {"cells": m, "upper": [extremes(m[i+2], sum(m[i:i+3])) for i in range(0, 9, 3)]}
    return out


def grouped(scores, a, b):
    result = []
    for r in (0, 1):
        for c in (0, 1):
            y = [v for i, v in enumerate(scores["enjoyment"])
                 if (scores[a][i] >= 6) == r and (scores[b][i] >= 6) == c]
            result.append({str(t): extremes(sum(x >= t*3 for x in y), len(y)) for t in (1, 2, 3)})
    assert sum((g["2"] or {"n": 0})["n"] for g in result) == N
    return result

def evaluate(scores, a, b, k):
    x = [band(v) for v in scores[a]]
    z = [band(v) for v in scores[b]]
    y = [int(v >= 6) for v in scores["enjoyment"]]
    counts = Counter(zip(x, z, y, strict=True))
    one = Counter(zip(x, y, strict=True))
    n1 = Counter(x)
    n2 = Counter(zip(x, z, strict=True))
    total = sum(y)
    errors = [0., 0., 0.]
    for (r, c, event), size in counts.items():
        pool = (total-event)/(len(y)-1)
        main = (one[r, 1]-event+k*pool)/(n1[r]-1+k)
        both = (counts[r, c, 1]-event+k*main)/(n2[r, c]-1+k)
        for j, forecast in enumerate((pool, main, both)):
            assert 0 <= forecast <= 1
            errors[j] += size * (forecast-event)**2
    return [round(s/len(y), 8) for s in errors]


def run():
    data = get_data()
    out = {"n": N, "removals": DELETE, "scales": describe(data), "tables": tables(data)}
    freq = Counter(data["enjoyment"])
    out["enjoymentCounts"] = [freq[i] for i in range(-9, 10)]
    out["rates"] = [extremes(sum(v >= t*3 for v in data["enjoyment"]), N) for t in (1, 2, 3)]
    out["groups"] = []
    for a, b in [("challenge", "mastery"), ("autonomy", "curiosity")]:
        out["groups"].append({"axes": [a, b], "rates": grouped(data, a, b),
                              "loss": {str(k): evaluate(data, a, b, k) for k in [5, 20, 80]}})
    return out


if __name__ == "__main__":
    data = run()
    text = "window.EXPERIENCE = " + json.dumps(data, separators=(",", ":")) + ";\n"
    (HERE / "experience.js").write_text(text, encoding="utf8", newline="\n")
    print("Means incompatible with a screened subset",
          [key for key, entry in data["scales"].items() if not entry["feasible"]])
    print(data["scales"]["enjoyment"], data["enjoymentCounts"])
    print(data["rates"])
    for group in data["groups"]:
        print(group["axes"], group["loss"])
        print([c["2"] for c in group["rates"]])
