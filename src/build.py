"""Turn the raw World Bank files into the results tables and the dashboard data.

Run from anywhere:  python src/build.py
"""
import json

import numpy as np
import pandas as pd
from scipy.cluster.vq import kmeans2
from scipy.spatial.distance import cdist

import worldbank as wb

MEASURES = {"hungry": "SN.ITK.DEFC.ZS", "insecure": "SN.ITK.MSFI.ZS", "stunted": "SH.STA.STNT.ME.ZS"}
YEAR = 2024                # latest year with all three measures
GROUPS = 3                 # see results/group_tests.csv for why
STARTS, RESAMPLES = 50, 30


def scaled(table):
    """Put the three measures on one footing. Square roots keep a few very high values from dominating."""
    root = np.sqrt(table)
    return ((root - root.mean()) / root.std()).to_numpy()


def kmeans(points, k, seed):
    """Best of many random starts. Returns the group centres and each point's group."""
    best = None
    for start in range(STARTS):
        centres, label = kmeans2(points, k, minit="++", seed=seed * 1000 + start)
        if len(set(label)) == k:
            spread = ((points - centres[label]) ** 2).sum()
            if best is None or spread < best[0]:
                best = (spread, centres, label)
    return best[1], best[2]


def silhouette(points, label):
    """How much closer each point is to its own group than to the next one (1 is ideal, 0 is none)."""
    distance, scores = cdist(points, points), []
    for i, own in enumerate(label):
        mates = (label == own) & (np.arange(len(label)) != i)
        inside = distance[i][mates].mean()
        outside = min(distance[i][label == other].mean() for other in set(label) - {own})
        scores.append((outside - inside) / max(inside, outside))
    return float(np.mean(scores))


def agreement(first, second):
    """Adjusted Rand index: 1 means identical groupings, 0 means no better than chance."""
    table = pd.crosstab(first, second).to_numpy()
    pairs = lambda v: (v * (v - 1) / 2).sum()
    rows, cols, total = pairs(table.sum(1)), pairs(table.sum(0)), len(first) * (len(first) - 1) / 2
    expected = rows * cols / total
    return (pairs(table) - expected) / ((rows + cols) / 2 - expected)


def test_groups(points):
    """Try two to six groups. Stability: regroup random resamples and see if countries stay put."""
    rows = []
    for k in range(2, 7):
        _, label = kmeans(points, k, 0)
        random, scores = np.random.default_rng(1), []
        for i in range(RESAMPLES):
            centres, _ = kmeans(points[random.choice(len(points), len(points))], k, i + 1)
            scores.append(agreement(label, cdist(points, centres).argmin(1)))
        rows.append((k, round(silhouette(points, label), 3), round(float(np.mean(scores)), 2), round(min(scores), 2)))
    return pd.DataFrame(rows, columns=["groups", "silhouette", "stability_mean", "stability_worst"])


def group(table, people):
    """Sort countries into groups, ordered from lowest to highest burden, and find each one's closest matches."""
    points = scaled(table)
    centres, label = kmeans(points, GROUPS, 0)
    rank = np.argsort(np.argsort(centres.sum(1)))
    distance = cdist(points, points)
    out = table.round(1).copy()
    out.insert(0, "country", people["name"])
    out["group"] = rank[label] + 1
    out["closest"] = [" ".join(table.index[np.argsort(row)[1:4]]) for row in distance]
    return out.rename_axis("code").reset_index()


def main():
    """Build everything."""
    data = {key: wb.load(code) for key, code in MEASURES.items()}
    people = wb.countries(MEASURES["hungry"])
    latest = pd.DataFrame({key: table[YEAR] for key, table in data.items()}).reindex(people.index).dropna()
    tests = test_groups(scaled(latest))
    groups = group(latest, people)

    series = pd.concat(
        [table.loc[table.index.isin([*people.index, *wb.REGIONS])].rename_axis("code").reset_index()
         .melt("code", var_name="year", value_name="value").dropna().assign(measure=key) for key, table in data.items()])
    series["value"] = series["value"].round(1)
    series = series.sort_values(["measure", "code", "year"])[["measure", "code", "year", "value"]]

    kenya = {key: table.loc["KEN"] for key, table in data.items()}
    world = data["hungry"].loc["WLD"].dropna()
    low = int(world.round(1).idxmin())
    head = {
        "year": YEAR, "countries": len(latest),
        "kenya_insecure_2015": kenya["insecure"][2015], "kenya_insecure_last": kenya["insecure"][YEAR],
        "kenya_stunted_2015": kenya["stunted"][2015], "kenya_stunted_last": kenya["stunted"][YEAR],
        "kenya_hungry_2015": kenya["hungry"][2015], "kenya_hungry_last": kenya["hungry"][YEAR],
        "world_low_year": low, "world_low": world[low], "world_last": world[YEAR],
        "link_insecure_stunted": latest["insecure"].corr(latest["stunted"], method="spearman"),
    }
    head = {k: v if isinstance(v, int) else round(float(v), 2 if k.startswith("link") else 1) for k, v in head.items()}

    wb.write_table("measures", series)
    wb.write_table("groups", groups)
    wb.write_table("group_tests", tests)
    wb.write_json(wb.ROOT / "results" / "headline.json", head)

    nested = {}
    for (code, key), part in series.groupby(["code", "measure"]):
        nested.setdefault(code, {})[key] = part[["year", "value"]].to_numpy().tolist()
    wb.write_dashboard({
        "goal": 2, "head": head,
        "regions": {c: {"name": n, "s": nested[c]} for c, n in wb.REGIONS.items()},
        "countries": {c: {"name": r["name"], "region": r["region"], "s": nested.get(c, {})} for c, r in people.iterrows()},
        "groups": {r["code"]: [r["group"], r["closest"].split()] for _, r in groups.iterrows()},
        "tests": tests.to_dict("records"),
    })
    print(json.dumps(head, indent=2))
    print(tests.to_string(index=False))
    print(groups.groupby("group")[list(MEASURES)].agg("mean").round(1).assign(n=groups["group"].value_counts()))


if __name__ == "__main__":
    main()
