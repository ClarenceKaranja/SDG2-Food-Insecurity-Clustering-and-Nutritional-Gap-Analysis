# SDG 2: Do hunger and child stunting go together?

An interactive dashboard that compares undernourishment, food insecurity and child stunting across countries. Part of a series with one project for each Sustainable Development Goal.

**Finding.** Food insecurity and child stunting usually go together, but in Kenya they have moved apart since 2015: food insecurity rose from 51% to 72% while stunting fell from 25% to 18%.

![Two charts. Left: in Kenya, food insecurity and undernourishment rise after 2015 while child stunting keeps falling. Right: across 109 countries, more food insecurity usually means more child stunting, and Kenya sits below most countries with similar food insecurity.](results/kenya_and_the_world.png)

## Open the dashboard

Download the project and open `dashboard/index.html` in a browser. It needs no server and no internet connection. You can:

- guess what happened to child stunting in Kenya, then check
- follow three measures for any country
- find a country's closest matches on a chart of 109 countries
- compare regions over time

## Problem

SDG 2 aims to end hunger and all forms of malnutrition by 2030. Hunger has several measures, and they do not always move together. This project asks when they do, where they do not, and which countries are in a similar place.

## Key findings

- Countries with more food insecurity usually have more child stunting (rank correlation 0.74 across 109 countries in 2024).
- Kenya is an exception. Stunting builds up over years and also depends on health care, water and mothers' health, so it can improve while food gets harder to afford. The data here do not show which of these explains Kenya.
- World undernourishment fell to 7.2% in 2017 and was 8.1% in 2024.

## Data and ethics

| Series | World Bank code | Original source |
|---|---|---|
| Undernourishment | `SN.ITK.DEFC.ZS` | FAO |
| Moderate or severe food insecurity | `SN.ITK.MSFI.ZS` | FAO |
| Child stunting, modelled estimate | `SH.STA.STNT.ME.ZS` | UNICEF, WHO and World Bank |

Licence: CC BY 4.0, as stated in the World Bank's record for each series. Download date, web address and checksum for each file are in [`data/sources.json`](data/sources.json).

The data are national and regional totals, with no personal information. Limits to keep in mind:

- Undernourishment and stunting are modelled estimates, so small yearly changes mean little.
- The lowest undernourishment value published is 2.5%, which stands for "2.5% or fewer".
- Only countries with all three measures in 2024 are grouped. Some of the hungriest places are missing.
- The charts show which things go together, not what causes what.

## Methods

1. **Link between measures.** Spearman rank correlation across countries.
2. **Groups.** K-means clustering on all three measures, for countries only. Square roots are taken first so that a few very high values do not dominate, then each measure is put on the same scale.
3. **How good are the groups?** Two to six groups were tried. Three were used because they gave the most stable result when countries were resampled 30 times (average agreement 0.88 out of 1, worst 0.61). The silhouette score is 0.43, where 1 is a clean split, so the groups overlap: countries sit along a slope. Two groups separate slightly better (0.50) but say less. Results are in [`results/group_tests.csv`](results/group_tests.csv).
4. **Closest matches.** The three countries nearest on the same three measures.

## Reproduce it

Python 3.13.

```
pip install -r requirements.txt
python src/build.py
python src/check.py
```

`build.py` rebuilds every table and the dashboard data from the files in `data/raw`. `check.py` recalculates the published figures with separate code and confirms they match. To refresh the data, run `python src/download_data.py` first; newer files will change the results. [`notebooks/main.ipynb`](notebooks/main.ipynb) walks through the analysis.

## What changed from the first version (August 2025)

The first version clustered a single measure and mixed regional totals with countries. It also described ANOVA tests and a Plotly dashboard that were not in the code. The clustering is now done on three measures for countries only. There is no ANOVA: testing whether groups differ on the same measures used to form them would always say yes.

## Future improvements

- Add food prices, to see whether they explain the gap between food insecurity and stunting.
- Add county-level data for Kenya from its health surveys.

Author: Clarence Karanja
