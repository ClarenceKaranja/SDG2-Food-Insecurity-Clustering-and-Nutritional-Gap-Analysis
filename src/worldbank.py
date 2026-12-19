"""Read, download and describe World Bank indicator files.

Each file in data/raw is the zip the World Bank serves for one indicator,
kept unchanged so the results can be rebuilt exactly.
"""
import hashlib
import io
import json
import time
import urllib.request
import zipfile
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
URL = "https://api.worldbank.org/v2/en/indicator/{}?downloadformat=csv"
REGIONS = {"WLD": "World", "SSF": "Sub-Saharan Africa", "SAS": "South Asia", "EAS": "East Asia & Pacific",
           "LCN": "Latin America & Caribbean", "ECS": "Europe & Central Asia",
           "MEA": "Middle East, North Africa, Afghanistan & Pakistan", "NAC": "North America"}
REGION_CODE = {"Sub-Saharan Africa": "SSF", "South Asia": "SAS", "East Asia & Pacific": "EAS",
               "Latin America & Caribbean": "LCN", "Europe & Central Asia": "ECS",
               "Middle East & North Africa": "MEA", "North America": "NAC"}


def load(code):
    """Read one indicator as a table: one row per country, one column per year."""
    with zipfile.ZipFile(RAW / f"{code}.zip") as z:
        name = next(n for n in z.namelist() if n.startswith("API_"))
        table = pd.read_csv(z.open(name), skiprows=4, keep_default_na=False, na_values=[""])
    years = [c for c in table.columns if c.isdigit()]
    out = table.set_index("Country Code")[years].astype(float)
    out.columns = [int(y) for y in years]
    return out


def countries(code):
    """Names and regions. Aggregates such as 'World' have no region and are left out."""
    with zipfile.ZipFile(RAW / f"{code}.zip") as z:
        name = next(n for n in z.namelist() if n.startswith("Metadata_Country"))
        meta = pd.read_csv(z.open(name), encoding="utf-8-sig", keep_default_na=False)
    meta = meta[meta["Region"] != ""].set_index("Country Code")
    return pd.DataFrame({"name": meta["TableName"], "region": meta["Region"].map(REGION_CODE)})


def pairs(row):
    """Turn one country's row into [[year, value], ...], skipping empty years."""
    return [[int(y), float(v)] for y, v in row.dropna().items()]


def write_json(path, value):
    """Save a small, readable JSON file."""
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


def write_table(name, table):
    """Save a results table."""
    table.to_csv(ROOT / "results" / f"{name}.csv", index=False, encoding="utf-8", lineterminator="\n")


def write_dashboard(payload):
    """Write the one data file the dashboard reads."""
    payload["sources"] = json.loads((ROOT / "data" / "sources.json").read_text(encoding="utf-8"))
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    (ROOT / "dashboard" / "data.js").write_text(f"window.SDG_DATA={text};\n", encoding="utf-8", newline="\n")


def fetch(code, tries=6):
    """Return the zip for one indicator, retrying when the server is busy."""
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(URL.format(code), timeout=90) as reply:
                body = reply.read()
            zipfile.ZipFile(io.BytesIO(body))
            return body
        except (OSError, zipfile.BadZipFile):
            if attempt == tries - 1:
                raise
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(code)


def describe(code, retrieved):
    """Record where a raw file came from, with a checksum."""
    path = RAW / f"{code}.zip"
    with zipfile.ZipFile(path) as z:
        name = next(n for n in z.namelist() if n.startswith("API_"))
        head = z.open(name).read(400).decode("utf-8-sig").splitlines()
    return {
        "code": code,
        "file": f"data/raw/{code}.zip",
        "url": URL.format(code),
        "world_bank_last_updated": next(h for h in head if "Last Updated" in h).split('"')[3],
        "retrieved": retrieved,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "licence": "CC BY 4.0",
    }
