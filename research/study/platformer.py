"""Audit direct engagement comparisons. No demographic or media input. Outputs aggregates only."""
import argparse
from collections import Counter
import csv
from hashlib import sha256
import io
import json
from pathlib import Path
import re
import sys

import numpy as np

NAMES = ["engagement", "frustration", "challenge"]


def table(text):
    result = []
    for row in csv.reader(io.StringIO(text.strip())):
        fields = [x.strip() for x in row]
        while fields and not fields[-1]:
            fields.pop()
        if not fields:
            continue
        if len(fields) != 10:
            raise ValueError("Expected pair index, six ratings and three direct choices.")
        values = [int(v) for v in fields]
        assert all(-1 <= v <= 4 for v in values[1:7])
        assert all(-1 <= v <= 3 for v in values[7:])
        result.append(tuple(values))
    # One source file skips a pair number. Keep order, without filling the gap.
    indices = [r[0] for r in result]
    assert result and indices[0] == 1 and indices == sorted(set(indices))
    return result


def compare_ratings(rows, j):
    direct = [r[7+j] for r in rows]
    first = [r[1+j] for r in rows]
    second = [r[4+j] for r in rows]
    scores = [(a, b, y) for a, b, y in zip(first, second, direct)
              if a >= 0 and b >= 0 and a != b and y in [0, 1]]
    lower = sum(int(b < a) == y for a, b, y in scores)
    return {"choice_counts": dict(sorted(Counter(direct).items())), "unequal_and_decisive": len(scores),
            "lower_number_agrees": lower, "higher_number_agrees": len(scores)-lower}


def choices(panels, j):
    series = [[int(r[7] == r[7+j]) for r in rows if r[7] in (0, 1) and r[7+j] in (0, 1)]
              for rows in panels]
    first = [x[0] for x in series if x]
    scored = []
    by_initial = {0: [], 1: []}
    for s in series:
        if len(s) < 2:
            continue
        # Train the majority rule on the other participants' first decisive pairs only.
        votes = sum(first) - s[0]
        n = len(first)-1
        p = float(np.mean(s[1:]))
        base = .5 if votes*2 == n else p if votes*2 > n else 1-p
        personal = p if s[0] else 1-p
        scored.append([personal, base, p, 1-p, personal-base])
        by_initial[s[0]].append(p)
    results = {"first_pairs": len(first), "eligible_people": len(scored),
               "test_pairs": sum(max(0, len(s)-1) for s in series),
               "eligible_by_first": [len(v) for v in by_initial.values()],
               "followup_alignment_by_first": [float(np.mean(v)) if v else None for v in by_initial.values()]}
    if scored:
        values = np.array(scored)
        for key, column in zip(["personal", "others", "always_same", "always_opposite", "difference"], values.T):
            results[key] = round(float(column.mean()), 6)
        rng = np.random.default_rng(42)
        delta = rng.choice(values[:, -1], (5000, len(scored))).mean(1)
        results["difference_interval"] = np.quantile(delta, [.025, .975]).round(6).tolist()
    return results


def evaluate(texts):
    panels = sorted([table(t) for t in texts if t.strip()])
    rows = [r for p in panels for r in p]
    unique = []
    complete = []
    for p in panels:
        seen, kept = set(), []
        for r in p:
            if -1 not in r[1:]:
                if r[1:] in seen:
                    continue
                seen.add(r[1:])
            kept.append(r)
        unique.append(kept)
        if len(kept) == len(p):
            complete.append(p)
    many = [p for p in panels if len(p)>1]
    counts = Counter(tuple(p) for p in panels)
    out = {
        "normalized_sha256": sha256(json.dumps(panels, separators=(",", ":")).encode()).hexdigest(),
        "nonempty_tables": len(panels), "pairs": len(rows), "pair_counts": dict(sorted(Counter(map(len, panels)).items())),
        "multi_pair_files": len(many),
        "files_missing_pair_numbers": sum(p[-1][0]!=len(p) for p in panels),
        "all_vectors_same_in_multi": sum(len(set(r[1:] for r in p)) == 1 for p in many),
        "files_with_duplicate_complete_vectors": len(panels)-len(complete),
        "removed_complete_repeats": len(rows)-sum(map(len, unique)),
        "identical_table_groups": sum(v>1 for v in counts.values()),
        "tables_in_identical_groups": sum(v for v in counts.values() if v>1),
        "ratings": {label: compare_ratings(rows, j) for j, label in enumerate(NAMES)},
        "alignment": {}
    }
    for j in (2, 1):
        out["alignment"][NAMES[j]] = {
            "as_recorded": choices(panels, j),
            "distinct_vectors": choices(unique, j),
            "files_without_repeats": choices(complete, j)
        }
    return out


def event_check(texts, counts):
    # Post hoc check using filenames only. No event contents or videos are opened.
    panels = [table(t) for t in texts]
    matched = sorted([p for p, n in zip(panels, counts) if 2*len(p) == n])
    clean = [p for p in matched if len({r[1:] for r in p})==len(p)]
    return {"event_table_count": sum(counts), "files_with_matching_counts": len(matched),
            "challenge_matched": choices(matched, 2), "matched_without_repeats": choices(clean, 2)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root", help="Directory with one Pref.csv per participant subfolder, or - for a JSON list of CSV strings")
    parser.add_argument("--out", type=Path, default=Path(__file__).with_name("platformer_results.json"))
    parser.add_argument("--audit-counts", action="store_true", help="Also count A/B CSV filenames within each subfolder")
    args = parser.parse_args()
    if args.root == "-":
        texts = json.load(sys.stdin)
        if args.audit_counts:
            counts, texts = zip(*texts)
    else:
        files = [p for p in Path(args.root).rglob("*") if p.is_file() and p.name.casefold().endswith("pref.csv")]
        texts = [p.read_text(encoding="utf-8-sig") for p in files]
        if args.audit_counts:
            counts = [sum(bool(re.search(r"[AB]\.csv$", f.name, re.I)) for f in p.parent.iterdir() if f.is_file()) for p in files]
    if not texts:
        raise RuntimeError("No preference files found")
    result = evaluate(texts)
    if args.audit_counts:
        result["event_check"] = event_check(texts, counts)
    output = json.dumps(result, indent=2, allow_nan=False)+"\n"
    args.out.write_text(output, encoding="utf-8", newline="\n")
    print(output)
