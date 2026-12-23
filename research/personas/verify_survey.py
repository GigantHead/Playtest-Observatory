"""Independent pandas and NumPy verification. Requires a network connection."""
import hashlib
import math
import io
import urllib.request
import json
from pathlib import Path
import pandas as pd
import numpy as np

HERE = Path(__file__).resolve().parent
data = json.loads((HERE / 'survey.js').read_text(encoding="utf8").split(' = ', 1)[1].strip().removesuffix(';'))
inputs = [
    ('https://osf.io/download/4wutv/', '4a090cdacb8165881422f6c3d197b01568c4b265ee3ce46b7ef7700db508fc23', 2018),
    ('https://files.osf.io/v1/resources/au863/providers/osfstorage/5d2874641c5b4a001b9f6771', '76dea294701032e3f674d8c0433fb66f91818ce958c80cd11d0c3f007887ea39', 2017)
]
keys = {
    'Strategic management': ('Score_SRM',1), 'Puzzles': ('Score_Puzzle',2),
    'Sports and cards': ('Score_Sports',4),
    'Artistic movement': ('Score_Arts',3), 'RPG elements': ('Score_RP',5),
    'Virtual goods': ('Score_Goods',6), 'Simulation': ('Score_Sim',7),
    'Action elements': ('Score_AG',8), 'Progression': (None,9),
    'Challenge': ('Score_Action',None), 'Goal pursuit': ('Score_Goal',None),
    'Narrative': ('Score_Immersion',None), 'Social play': ('Score_Social',None),
    'Aesthetics': ('Score_Aesthetic',None), 'Multiplayer': ('Styles_Multiplayer',None),
    'Abstract controls': ('Styles_Abstract',None), 'Competitive community': ('Styles_Community',None),
    'Casual sessions': ('Styles_Casual',None)
}
frames = {}
for url, digest, year in inputs:
    with urllib.request.urlopen(url, timeout=60) as r:
        raw = r.read(500000)
    assert hashlib.sha256(raw).hexdigest() == digest
    keep = {col if year == 2018 else 'GAME_MEAN_' + str(ix): label
            for label, (col, ix) in keys.items() if (col if year == 2018 else ix)}
    frame = pd.read_csv(io.BytesIO(raw), usecols=list(keep), encoding_errors='replace',
                        float_precision='round_trip').rename(columns=keep)
    if year == 2017:
        frame = (frame-1)*25
    assert len(frame) == {2017:188, 2018:332}[year]
    assert frame.notna().all().all() and frame.ge(0).all().all() and frame.le(100).all().all()
    frames[year] = frame
    print(year, frame.agg(['mean','std']).round(2).to_dict())
    print('Identical columns',[(a,b) for a in frame for b in frame if a<b and frame[a].equals(frame[b])])

def metrics(matrix):
    x = np.asarray(matrix).reshape(3,3)
    joint = x/x.sum()
    product = np.outer(joint.sum(1),joint.sum(0))
    return joint,product

def tv(a,b):
    return np.maximum(a-b,0).sum()

n = 0
for setting in data['sets'] + [r['earlier'] for r in data['transfer']]:
    f = frames[setting['year']][setting['axes']]
    assert setting['base'] == len(f)
    for t in [65,75,85]:
        out = setting[str(t)]
        subset = f.loc[f.iloc[:,0]>=t]
        bins = [0.,50.,75.,101.]
        hist = np.histogram2d(*subset.values[:,1:].T, bins=bins)[0].astype(int)
        assert len(subset) == out['n'] == hist.sum()
        assert hist.ravel().tolist() == out['cells']
        assert hist.sum(axis=0).tolist() == out['cols'] and hist.sum(axis=1).tolist() == out['rows']
        assert np.allclose(subset.quantile([.25,.5,.75]).T, out['q'], rtol=0,atol=.000051)
        assert abs(tv(*metrics(hist)) - out['tv']) <= .00000051
        # Wilson score limits as roots of the score test equation.
        size = hist.sum()
        p = hist[2,2]/size
        z2 = 3.841458820694124
        ci = np.sort(np.roots([size+z2,-2*p*size-z2,size*p*p]))
        assert np.allclose(ci,out['interval'],rtol=0,atol=.00000051)
        n += 1
for item in data['transfer']:
    target, _ = metrics(data['sets'][item['card']-1]['75']['cells'])
    joint, product = metrics(item['earlier']['75']['cells'])
    assert abs(tv(target,joint)-item['joint']) <= .00000051
    assert abs(tv(target,product)-item['product']) <= .00000051
print('Verified', n,'joint tables and all three transport comparisons.')
