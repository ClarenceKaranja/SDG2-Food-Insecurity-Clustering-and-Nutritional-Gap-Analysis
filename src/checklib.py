"""Small helpers for check.py. Standard library only, and no code shared with build.py."""
import csv
import hashlib
import io
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
problems = []


def expect(ok, message):
    """Print one check and remember it if it failed."""
    print("ok  " if ok else "FAIL", message)
    if not ok:
        problems.append(message)


def read(code):
    """Return {country code: {year: value}} straight from a raw World Bank file."""
    with zipfile.ZipFile(ROOT / "data" / "raw" / f"{code}.zip") as z:
        name = next(n for n in z.namelist() if n.startswith("API_"))
        rows = list(csv.reader(io.TextIOWrapper(z.open(name), "utf-8-sig")))
    header = rows[4]
    return {row[1]: {int(year): float(cell) for year, cell in zip(header, row) if year.isdigit() and cell}
            for row in rows[5:]}


def text(path):
    """Read a project file as text."""
    return (ROOT / path).read_text(encoding="utf-8")


def table(name):
    """Read a results table as a list of rows."""
    return list(csv.DictReader(io.StringIO(text(f"results/{name}.csv"))))


def opening():
    """Load the published files and run the checks every goal shares."""
    head = json.loads(text("results/headline.json"))
    data = json.loads(re.fullmatch(r"window\.SDG_DATA=(.*);\n", text("dashboard/data.js"), re.S).group(1))
    for source in data["sources"]:
        digest = hashlib.sha256((ROOT / source["file"]).read_bytes()).hexdigest()
        expect(digest == source["sha256"], f"{source['code']} raw file matches its recorded checksum")
    expect(data["head"] == head, "dashboard and results folder quote the same headline figures")
    page = "".join(text(f"dashboard/{f}") for f in ("index.html", "kit.css", "goal.css"))
    loads = re.findall(r'(?:src=|<link[^>]*href=|url\(|@import\s*)["\']?(https?:[^"\')\s]+)', page)
    code = text("dashboard/kit.js") + text("dashboard/goal.js")
    expect(not loads and not re.search(r"\bfetch\(|XMLHttpRequest|import\(", code), "the dashboard makes no outside requests")
    return head, data


def headline(head, truth, slack):
    """Compare every headline figure with a fresh calculation."""
    expect(set(truth) == set(head), "every headline figure has a check")
    for key, value in truth.items():
        room = slack.get(key, 0.0501)
        expect(abs(head[key] - value) <= room, f"headline {key}: {head[key]}")


def series_match(data, raw, first_year=0):
    """Every point drawn on the dashboard must equal the raw value, rounded to one decimal."""
    wrong = points = 0
    for code, place in [*data["countries"].items(), *data["regions"].items()]:
        for key, values in place["s"].items():
            source = {y: v for y, v in raw[key][code].items() if y >= first_year}
            points += len(values)
            wrong += len(source) != len(values) or any(abs(source[int(y)] - v) > 0.0501 for y, v in values)
    expect(wrong == 0 and points > 5000, f"all {points} dashboard points match the raw files")


def finish():
    """Report and return the exit code."""
    print(f"\n{len(problems)} problem(s)")
    return 1 if problems else 0
