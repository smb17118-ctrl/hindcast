"""Independent arithmetic on the published tables, with no model or scoring imports.

These are cross-checks of the original estimands. They do not select a forecast,
resample history, create new comparisons or replace the registered replay.
"""

import json
from collections import defaultdict
from math import fsum, isclose, sqrt
from pathlib import Path
from statistics import mean, stdev

from scipy.stats import t


def read(path):
    return json.loads(Path(path).read_bytes())


def matches(actual, expected):
    assert isclose(actual, expected, rel_tol=0, abs_tol=1e-10), (actual, expected)


def test_calendar_effects_and_reference_intervals():
    """Reconstruct C1 and C2 independently from published country-group losses."""
    cells = read("results/confirmatory/detail.json")["errors"]
    comparisons = read("results/confirmatory/comparisons.json")
    for row in comparisons.values():
        kind, h, observed = row["comparison"], row["horizon"], row["groups"]
        if kind in ("C1", "C2"):
            # A fixed horizon has the same number of families at each eligible
            # country-year. Raw n therefore gives the country shares within a group.
            pool = [x for x in cells if x["h"] == h and (kind == "C1" or x["country"] != "USA")]
            assert sum(x["n"] for x in pool) == row["n"]
            base = "TMC" if kind == "C1" else "USMC"
            for i, value in enumerate(observed):
                sample = [x for x in pool if x["group"] == i]
                gap = fsum(x["n"] * (x["brier"][base] - x["brier"]["WB"]) for x in sample)
                matches(value, gap / sum(x["n"] for x in sample))
        q = len(observed)
        assert q == row["q"] and len(row["origins"]) == q
        matches(mean(observed), row["mean"])
        phases = row["phases"]
        assert row["phase_ids"] == list(range(h)) and len(phases) == h
        if q < 3:
            assert row["verdict"] == "Not testable" and row["interval"] == [None, None]
            continue
        radius = stdev(observed) / sqrt(q) * t.isf((1 - row["level"]) / 2, q - 1)
        lo, hi = mean(observed) - radius, mean(observed) + radius
        matches(lo, row["interval"][0])
        matches(hi, row["interval"][1])
        target = "Inconclusive"
        if min([lo, *phases]) > 0:
            target = "Supported"
        elif max([hi, *phases]) < 0:
            target = "Contradicted"
        assert row["verdict"] == target


def test_weighted_records_decomposition_and_saving_ranges():
    tables = read("results/confirmatory/detail.json")
    for summary in [*tables["scores"].values(), *tables["plans"].values()]:
        for metrics in summary.values():
            matches(metrics["skill"], 1 - metrics["brier"] / summary["CLIM"]["brier"])
            binned = metrics["uncertainty"] + metrics["reliability"] - metrics["resolution"]
            matches(binned, metrics["binned"])
            matches(metrics["brier"], binned + metrics["residual"])
    for row in tables["bands"] + tables["receipts"]:
        if not row["supported"]:
            assert not set(row) & {"observed", "forecast", "periods", "gap_pp", "range"}
            continue
        groups = row["periods"]
        for field in ("pairs", "n"):
            assert sum(g[field] for g in groups) == row[field]
        for field in ("observed", "forecast"):
            matches(fsum(g["pairs"] * g[field] for g in groups) / row["pairs"], row[field])
        rates = [g["observed"] for g in groups]
        assert [min(rates), max(rates)] == row["range"]
        for item in [row, *groups]:
            matches(item["gap_pp"], (item["observed"] - item["forecast"]) * 100)
    for horizon, ranges in tables["ranges"].items():
        assert ranges["total"] * 3 == tables["plans"]["save-" + horizon]["WB"]["n"]
        for series in ("raw", "adjusted"):
            row = ranges[series]
            for key in ("width", "coverage"):
                matches(fsum(g[key] * g["n"] for g in row["groups"]) / row["n"], row[key])


def test_every_time_machine_outcome_and_resolved_base_rate():
    history = read("web/public/data/origins.json")["rows"]
    forward = read("registry/2020-origin.json")["forecasts"]
    panel = {m["code"]: m["rows"] for m in read("web/public/data/returns.json")["markets"]}
    info = read("results/data_audit/summary.json")
    assert len(history) == sum(info["eligible"][h]["pairs"] for h in ("20", "30"))
    assert len({(r["kind"], r["country"], r["year"]) for r in history}) == len(history)
    results = defaultdict(list)
    for row in history:
        kind = row["kind"]
        h = row["resolves"] - row["year"]
        assert (kind, h) in (("save", 20), ("spend", 30))
        start = row["year"] - info["first"] + 1
        returns = panel[row["country"]][start : start + h]
        assert len(returns) == h and None not in returns
        # Discount the stream back to the origin. Each cash flow is at the
        # start of a year. This runs backwards, independently of the app.
        required = 0.0 if kind == "spend" else fsum(1.02**j for j in range(1, h + 1))
        for equity, bond in reversed(returns):
            gross = (1 + 0.6 * equity + 0.4 * bond) * 0.998
            required = required / gross + (0.04 if kind == "spend" else -1)
        assert row["outcome"] == (required <= (1 if kind == "spend" else 0))
        results[kind].append((row["resolves"], row["outcome"]))
    for row in history + forward:
        known = [y for date, y in results[row["kind"]] if date <= row["year"]]
        matches(row["p"]["CLIM"], (1 + sum(known)) / (2 + len(known)))
        matches(row["p"]["HINDCAST"], row["p"]["TILT" if row["gate"] else "WB"])


def test_browser_inputs_from_nominal_workbook_entries():
    """Recover calendar eligibility and real returns independently from the workbook."""
    from openpyxl import load_workbook

    book = load_workbook("data/raw/JSTdatasetR6.xlsx", read_only=True, data_only=True)
    raw = {}
    try:
        rows = book.worksheets[0].values
        header = list(next(rows))
        keys = [header.index(s) for s in ("iso", "year", "cpi", "eq_tr", "bond_tr")]
        for data in rows:
            country, year, price, equity, bond = [data[k] for k in keys]
            assert (country, year) not in raw
            raw[country, year] = price, equity, bond
    finally:
        book.close()

    panel = read("web/public/data/returns.json")["markets"]
    info = read("results/data_audit/summary.json")
    years = range(info["first"], info["last"] + 1)
    assert set(raw) == {(m["code"], y) for m in panel for y in years}
    known = defaultdict(set)
    for market in panel:
        code = market["code"]
        for year, shown in zip(years, market["rows"], strict=True):
            cpi, stock, bond = raw[code, year]
            lag = raw.get((code, year - 1), (None,))[0]
            if None in (stock, bond, cpi, lag):
                assert shown is None
                continue
            known[code].add(year)
            for value, rate in zip(shown, [stock, bond], strict=True):
                real = (1 + rate) * lag / cpi - 1
                # The browser file stores eleven decimal places.
                assert isclose(value, real, rel_tol=0, abs_tol=5.1e-12), (code, year)

    assert sum(map(len, known.values())) == info["investable"]
    for length, result in info["eligible"].items():
        h = int(length)
        eligible = set()
        for y in years:
            past = {code: sum(t <= y for t in obs) for code, obs in known.items()}
            if past["USA"] < 20 or sum(past.values()) < 200:
                continue
            future = set(range(y + 1, y + h + 1))
            for code, obs in known.items():
                if past[code] >= 20 and future <= obs:
                    eligible.add((code, y))
        assert len(eligible) == result["pairs"]
        assert len({c for c, _ in eligible}) == result["countries"]
        assert min(y for _, y in eligible) == result["first"]
        assert max(y for _, y in eligible) == result["last"]
        if h in (20, 30):
            archive = read("results/confirmatory/history.json")
            assert eligible == {
                (r["country"], r["year"]) for r in archive if r["resolves"] - r["year"] == h
            }
