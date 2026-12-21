"""Independent checks for the audience analyses. Only aggregates are printed."""
from collections import Counter, defaultdict
from hashlib import sha256
from itertools import combinations
import io
import json
from pathlib import Path
import numpy as np
import pandas as pd
from fetch import DATA, check_files, read
from traits import SOURCE, CHECK

root = Path(__file__).parent


def load(name):
    return json.loads((root / (name + ".json")).read_text())


def check_panels():
    result = load("audience_results")
    events = []
    for g, entry in load("cache/matches").items():
        for arena, question, bundle, winner in zip(
                *(entry[k] for k in ("arena", "judgement_type", "player_judgements", "outcome")),
                strict=True):
            if question != "fun":
                continue
            for p, response in bundle.items():
                events.append([g, arena, p, response[0], 0 if winner=="Draw" else 1 if winner==p else -1])
    ratings = pd.DataFrame(events, columns=["game", "match", "player", "y", "result"]).dropna()
    assert len(ratings) == result["raw"] and ratings.player.nunique()==152
    sim = pd.read_csv(DATA / "local.csv").set_index("game_id")[["emd", "challenge", "len"]]
    X = sim.loc[sorted(ratings.game.unique())]
    X = (X-X.mean())/X.std(ddof=0)
    counts = Counter()
    acc, loss = defaultdict(list), defaultdict(list)
    total = eligible = 0
    for arena, rows in ratings.groupby("match"):
        mat = rows.pivot(index="game", columns="player", values="y").dropna()
        who = rows.pivot(index="game", columns="player", values="result")
        for g, h in combinations(mat.index, 2):
            d = (mat.loc[g] - mat.loc[h]).prod()
            key = "tie" if d==0 else "same" if d>0 else "opposed"
            counts[key] += 1
            if who.loc[g].equals(who.loc[h]):
                counts["same_outcome_"+key] += 1
        mean = ratings[ratings.match!=arena].groupby("game").y.mean()
        for _, sub in rows.groupby("player"):
            y = sub.set_index("game").y.sort_index()
            A, b, actual = X.loc[y.index].values, mean[y.index].values, y.values
            scores, errors = defaultdict(list), defaultdict(list)
            for i,j in combinations(range(len(y)), 2):
                total += 1
                ix = [i,j]
                keep = [k for k in range(len(y)) if k not in ix]
                delta = (actual-b)[keep]
                pred = b[ix]+delta.sum()/(len(keep)+2)
                # Augmented regression by least squares, independently of the normal equations.
                z = A-A[keep].mean(0)
                aug = np.vstack([z[keep], np.eye(3)*np.sqrt(6)])
                beta = np.linalg.lstsq(aug, np.r_[delta, np.zeros(3)], rcond=None)[0]
                truth = actual[i]-actual[j]
                if truth:
                    eligible += 1
                for key,v in {"shared":b[ix], "scale":pred, "profile":pred+z[ix]@beta}.items():
                    errors[key].append(np.mean(np.abs(np.clip(v,0,100)-actual[ix])))
                    if truth:
                        gap = v[0]-v[1]
                        scores[key].append(.5 if abs(gap)<1e-8 else int(gap*truth>0))
            for key, a in scores.items():
                acc[key].append(np.mean(a))
            for key, a in errors.items():
                loss[key].append(np.mean(a))
    assert counts == result["opponents"]
    for metric, vals, pairs in [("ranking",acc,eligible), ("mae",loss,total)]:
        report = result["other_arenas"][metric]
        assert report["pairs"] == pairs
        for key,v in vals.items():
            assert len(v)==report["people"]
            np.testing.assert_allclose(np.mean(v),report[key]["value"],rtol=1e-9)
    print("D: aligned ratings, matched results, opponent disagreement and three held-pair models verified.")


def check_preferences():
    body = read(SOURCE)
    assert sha256(body).hexdigest()==CHECK
    x = pd.read_csv(io.BytesIO(body),usecols=lambda k:k.startswith("FavouriteGame") or k in
                    ["Score_Action","Score_Social","Styles_Multiplayer","Styles_Solo","Score_Immersion"])
    report = load("traits_results")
    columns = [f"FavouriteGame{k}" for k in range(1,4)]
    mentioned = x[columns].apply(lambda a:a.str.contains("Dark Souls",case=False,na=False,regex=False)).any(axis=1)
    high = x.Score_Action >= x.Score_Action.quantile(.75)
    assert (mentioned & high).sum()==report["high_challenge_share_mention"]==9
    for key,mask in {"mentioned":mentioned, "other":~mentioned, "high":high,
                     "high_less_social":high & (x.Score_Social<=x.Score_Social.quantile(.25)),
                     "high_more_social":high & (x.Score_Social>=x.Score_Social.quantile(.75))}.items():
        assert mask.sum()==report[key]["n"]
        for col in ["Score_Action","Score_Social","Score_Immersion","Styles_Multiplayer","Styles_Solo"]:
            k = "trait_means" if col.startswith("Score") else "style_means"
            np.testing.assert_allclose(x[mask][col].mean(), report[key][k][col], rtol=1e-9)
    print("E: survey checksum, title mentions, overlaps, subgroup sizes and preference means verified.")


if __name__=="__main__":
    check_files()
    check_panels()
    check_preferences()
