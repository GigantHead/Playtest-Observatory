"""Independent check by direct withholding and NumPy arrays. Run after experience.py."""
from pathlib import Path
import hashlib
import io
import json
import urllib.request
import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
expected = json.loads((HERE / "experience.js").read_text().split(" = ")[1].strip().removesuffix(";"))
url = ("https://redivis.com/api/v1/tables/datapages.item_response_warehouse:"
       "v85_0.FIVPEI_Perrig_2023_PXI/rows?format=csv")
with urllib.request.urlopen(url, timeout=80) as f:
    raw = f.read(2_000_000)
assert hashlib.sha256(raw).hexdigest() == '9b61baf017c68f2c84385180e1896101f8a809bed85dadfb496061600ca77e64'
t = pd.read_csv(io.BytesIO(raw), dtype={"id": str})
assert len(t) == 1551 * 33
w = t.pivot(index="id", columns="item", values="resp")
assert w.shape == (1551, 33) and not w.isna().any().any()
means = (w.T.groupby(lambda s: s.split("_")[1]).mean().T - 4.0)
assert len(means.columns) == 11
y = means.enjoyment
top = (y >= 2).astype(int).values
ybin = np.digitize(y, [1., 2.])
assert np.bincount((3*y).round().astype(int)+9, minlength=19).tolist() == expected["enjoymentCounts"]
for k, m in means.items():
    e = expected["scales"][k]
    assert abs(m.mean()-e["mean"]) < .00000051
    assert abs(m.std()-e["sd"]) < .00000051
    if k != "enjoyment":
        matrix = np.bincount(3*np.digitize(m, [1., 2.])+ybin, minlength=9)
        assert matrix.tolist() == expected["tables"][k]["cells"]

for comparison in expected["groups"]:
    a, b = comparison["axes"]
    x = np.digitize(means[a], [1., 2.])
    z = np.digitize(means[b], [1., 2.])
    group = 2 * (x == 2).astype(int)+(z == 2)
    for i in range(4):
        for cutoff in (1, 2, 3):
            part = y[group == i]
            d = comparison["rates"][i][str(cutoff)]
            assert [int((part >= cutoff).sum()), len(part)] == [d["k"], d["n"]]
            assert d["n"] > 33 and len(y)-d["n"] >= 33
            assert abs(d["lo"]-max(0, (d["k"]-33)/(d["n"]-33))) <= .000000051
            assert abs(d["hi"]-min(1, d["k"]/(d["n"]-33))) <= .000000051
    for weight in (5, 20, 80):
        errors = []
        for i in range(len(top)):
            others = np.arange(len(top)) != i
            first = others & (x == x[i])
            second = first & (z == z[i])
            p = top[others].mean()
            q = np.average(np.append(top[first], p), weights=np.append(np.ones(first.sum()), weight))
            r = np.average(np.append(top[second], q), weights=np.append(np.ones(second.sum()), weight))
            errors.append((np.array([p, q, r])-top[i])**2)
        np.testing.assert_allclose(np.mean(errors, axis=0), comparison["loss"][str(weight)], rtol=0, atol=5.1e-9)
print("Verified 11 scales, 10 joint tables, 24 rate bounds and 9,306 rows of held-out forecasts.")
