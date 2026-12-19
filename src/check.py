"""Check the published figures against the raw files, without using build.py.

Run:  python src/check.py
"""
import math
import sys
from statistics import mean, stdev

from checklib import expect, finish, headline, opening, read, series_match, table, text

CODES = {"hungry": "SN.ITK.DEFC.ZS", "insecure": "SN.ITK.MSFI.ZS", "stunted": "SH.STA.STNT.ME.ZS"}


def ranks(values):
    """Average ranks, as Spearman's correlation needs."""
    order = sorted(values)
    return [order.index(v) + (order.count(v) - 1) / 2 for v in values]


def correlation(a, b):
    """Pearson correlation."""
    ma, mb = mean(a), mean(b)
    top = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    return top / math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))


def main():
    """Run every check."""
    head, data = opening()
    raw = {key: read(code) for key, code in CODES.items()}
    year, kenya, world = head["year"], {k: raw[k]["KEN"] for k in raw}, raw["hungry"]["WLD"]
    rows = {r["code"]: r for r in table("groups")}
    real = [c for c in data["countries"] if all(year in raw[k].get(c, {}) for k in raw)]
    low = min(world, key=lambda y: round(world[y], 1))
    headline(head, {
        "year": max(y for y in kenya["hungry"]), "countries": len(real),
        "kenya_insecure_2015": kenya["insecure"][2015], "kenya_insecure_last": kenya["insecure"][year],
        "kenya_stunted_2015": kenya["stunted"][2015], "kenya_stunted_last": kenya["stunted"][year],
        "kenya_hungry_2015": kenya["hungry"][2015], "kenya_hungry_last": kenya["hungry"][year],
        "world_low_year": low, "world_low": world[low], "world_last": world[year],
        "link_insecure_stunted": correlation(ranks([raw["insecure"][c][year] for c in real]), ranks([raw["stunted"][c][year] for c in real])),
    }, {"link_insecure_stunted": 0.006})
    series_match(data, raw)

    # The groups: recompute distances and confirm every country sits with its nearest group centre.
    expect(set(rows) == set(real), f"the {len(rows)} grouped countries are exactly those with all three measures, no regions")
    columns = []
    for key in CODES:
        root = [math.sqrt(raw[key][c][year]) for c in real]
        columns.append([(v - mean(root)) / stdev(root) for v in root])
    place = dict(zip(real, zip(*columns)))
    group = {c: int(rows[c]["group"]) for c in real}
    centre = {g: [mean(place[c][i] for c in real if group[c] == g) for i in range(3)] for g in (1, 2, 3)}
    moved = [c for c in real if min(centre, key=lambda g, c=c: math.dist(place[c], centre[g])) != group[c]]
    expect(not moved, "every country is in the group whose centre is nearest (k-means has settled)")
    expect(sum(centre[1]) < sum(centre[2]) < sum(centre[3]), "groups run from lower to higher burden")
    wrong = [c for c in real if rows[c]["closest"].split() != sorted((o for o in real if o != c), key=lambda o, c=c: math.dist(place[c], place[o]))[:3]]
    expect(not wrong, "closest matches are the three nearest countries")
    scores = []
    for c in real:
        near = {g: [math.dist(place[c], place[o]) for o in real if o != c and group[o] == g] for g in centre}
        inside, outside = mean(near[group[c]]), min(mean(v) for g, v in near.items() if g != group[c])
        scores.append((outside - inside) / max(inside, outside))
    shown = next(t for t in data["tests"] if t["groups"] == 3)["silhouette"]
    expect(abs(mean(scores) - shown) < 0.001, f"silhouette for three groups: {shown}")

    claim = ("Food insecurity and child stunting usually go together, but in Kenya they have moved apart since 2015: "
             f"food insecurity rose from {head['kenya_insecure_2015']:.0f}% to {head['kenya_insecure_last']:.0f}% "
             f"while stunting fell from {head['kenya_stunted_2015']:.0f}% to {head['kenya_stunted_last']:.0f}%.")
    for path in ("dashboard/index.html", "README.md"):
        expect(claim in text(path), f"{path} states the computed finding")
        expect(f"{head['world_low']}%" in text(path) and f"{head['world_last']}%" in text(path) and str(low) in text(path),
               f"{path} states the computed world figures")
    return finish()


if __name__ == "__main__":
    sys.exit(main())
