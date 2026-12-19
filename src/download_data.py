"""Refresh the World Bank files this project uses. Newer files will change the results."""
import datetime

import worldbank as wb

SERIES = ["SN.ITK.DEFC.ZS", "SN.ITK.MSFI.ZS", "SH.STA.STNT.ME.ZS"]


def main():
    """Download every raw file and record where it came from."""
    wb.RAW.mkdir(parents=True, exist_ok=True)
    for code in SERIES:
        (wb.RAW / f"{code}.zip").write_bytes(wb.fetch(code))
        print("downloaded", code)
    today = datetime.date.today().isoformat()
    wb.write_json(wb.ROOT / "data" / "sources.json", [wb.describe(code, today) for code in SERIES])


if __name__ == "__main__":
    main()
