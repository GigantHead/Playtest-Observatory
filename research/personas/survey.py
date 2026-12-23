"""Rebuild survey.js with Python 3.10+. No rows, names or free text are written."""
import csv
import hashlib
import io
import json
import math
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCES = {
    2017: (
        "https://files.osf.io/v1/resources/au863/providers/osfstorage/5d2874641c5b4a001b9f6771",
        "76dea294701032e3f674d8c0433fb66f91818ce958c80cd11d0c3f007887ea39", 188,
    ),
    2018: (
        "https://osf.io/download/4wutv/",
        "4a090cdacb8165881422f6c3d197b01568c4b265ee3ce46b7ef7700db508fc23", 332,
    ),
}
DESIGN = json.loads((HERE / "design.json").read_text(encoding="utf-8"))
DIMS = DESIGN["dims"]


def download(year):
    url, digest, n = SOURCES[year]
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=80) as reply:
                data = reply.read(500_000)
            break
        except OSError:
            if attempt == 2:
                raise
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Reconcile the published {year} download before recalculating.")
    # Only the numeric fields below enter the analysis. Other columns may use legacy text.
    columns = {}
    for key, dim in DIMS.items():
        if year == 2017 and len(dim) == 3:
            columns[key] = "GAME_MEAN_" + str(dim[2])
        elif year == 2018 and dim[1]:
            columns[key] = dim[1]
    values = []
    for row in csv.DictReader(io.StringIO(data.decode("utf-8-sig", errors="replace"))):
        nums = {k: float(row[name]) for k, name in columns.items()}
        if year == 2017:
            nums = {k: (x - 1) * 25 for k, x in nums.items()}
        if not all(0 <= x <= 100 for x in nums.values()):
            raise ValueError(f"Bad score in {year}.")
        values.append(nums)
    if len(values) != n:
        raise ValueError(f"Expected {n} rows for {year}.")
    return values


def quartiles(xs):
    values = sorted(xs)
    out = []
    for p in (0.25, 0.5, 0.75):
        place = (len(values) - 1) * p
        i = math.floor(place)
        out.append(round(values[i] + (values[math.ceil(place)] - values[i]) * (place - i), 4))
    return out


def wilson(k, n):
    z = 1.959963984540054
    p = k / n
    center = (p + z*z / (2*n)) / (1 + z*z/n)
    half = z * math.sqrt((p*(1-p) + z*z / (4*n)) / n) / (1 + z*z/n)
    return [round(max(0, center - half), 6), round(min(1, center + half), 6)]


def bucket(value):
    return int(value >= 50) + int(value >= 75)


def proportions(freq):
    return [x / sum(freq) for x in freq]


def independent(freq):
    n = sum(freq)
    return [sum(freq[r:r+3]) * sum(freq[c::3]) / (n*n)
            for r in (0, 3, 6) for c in range(3)]


def distance(p, q):
    return round(sum(abs(a-b) for a, b in zip(p, q, strict=True)) / 2, 6)


def summarize(values, axes, cutoff):
    anchor, a, b = axes
    sample = [v for v in values if v[anchor] >= cutoff]
    cells = [0] * 9
    for v in sample:
        cells[bucket(v[a]) * 3 + bucket(v[b])] += 1
    n = len(sample)
    if not n:
        raise ValueError(f"No support for {axes} at {cutoff}.")
    return {
        "n": n, "cells": cells,
        "rows": [sum(cells[i:i+3]) for i in (0, 3, 6)],
        "cols": [sum(cells[i::3]) for i in range(3)],
        "q": [quartiles(v[d] for v in sample) for d in axes],
        "tv": distance(proportions(cells), independent(cells)),
        "interval": wilson(cells[-1], n),
    }


def analyze(inputs):
    def run(year, axes):
        results = {str(t): summarize(inputs[year], axes, t) for t in (65, 75, 85)}
        return {"year": year, "base": len(inputs[year]),
                "axes": [DIMS[k][0] for k in axes], **results}

    main = [run(2017 if "growth" in axes else 2018, axes) for axes in DESIGN["axes"]]
    checks = []
    for card, year in DESIGN["repeats"]:
        earlier = run(year, DESIGN["axes"][card-1])
        x = earlier["75"]["cells"]
        y = proportions(main[card-1]["75"]["cells"])
        checks.append({"card": card, "earlier": earlier,
                       "joint": distance(proportions(x), y),
                       "product": distance(independent(x), y)})
    return {"sets": main, "transfer": checks}


def format_js(report):
    return "window.SURVEY = " + json.dumps(report, ensure_ascii=False, separators=(",", ":")) + ";\n"


if __name__ == "__main__":
    result = analyze({year: download(year) for year in SOURCES})
    (HERE / "survey.js").write_text(format_js(result), encoding="utf-8", newline="\n")
    for i, setting in enumerate(result["sets"], start=1):
        print(i, setting["axes"], setting["75"]["n"], setting["75"]["cells"], setting["75"]["tv"])
    for item in result["transfer"]:
        print("Across years", item["card"], item["joint"], item["product"])
