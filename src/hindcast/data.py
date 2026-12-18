"""Input-only audit. Nothing here evaluates a plan."""

import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

from .engine import HORIZONS, H
from .files import load, save, sha
from .worlds import COUNTRIES, Panel, standardize

RAW = Path("data/raw/JSTdatasetR6.xlsx")
MANIFEST = Path("data/manifest.json")
FIELDS = ("cpi", "eq_tr", "bond_tr", "bill_rate", "eq_dp", "ltrate", "stir", "crisisJST")
ERA_EDGES = (1870, 1900, 1930, 1960, 1990, 2021)


def fetch():
    meta = load(MANIFEST)
    if not RAW.is_file():
        RAW.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(
            meta["url"],
            headers={"User-Agent": "Hindcast/1.0 (+https://github.com/smb17118-ctrl/hindcast)"},
        )
        target = RAW.with_suffix(".part")
        with urllib.request.urlopen(request, timeout=90) as stream:
            target.write_bytes(stream.read())
        if sha(target) != meta["sha256"]:
            raise ValueError("Published file changed. Check the data release.")
        target.rename(RAW)
    if sha(RAW) != meta["sha256"]:
        raise ValueError("Existing R6 file has a different checksum")
    return RAW


def frame():
    if sha(RAW) != load(MANIFEST)["sha256"]:
        raise ValueError("R6 checksum mismatch")
    d = pd.read_excel(RAW, engine="openpyxl").sort_values(["iso", "year"]).reset_index(drop=True)
    if d.duplicated(["iso", "year"]).any():
        raise ValueError("Duplicate country-year")
    codes = tuple(d.iso.unique())
    if codes != COUNTRIES or not np.array_equal(d.year, np.tile(np.arange(1870, 2021), len(codes))):
        raise ValueError("Unexpected country or year coverage")
    if d.country.isna().any() or d.groupby("iso").country.nunique().max() != 1:
        raise ValueError("Unexpected geography")
    for f in FIELDS:
        pd.to_numeric(d[f], errors="raise")
    return d


def trailing(x, width):
    return pd.DataFrame(x.T).rolling(width, min_periods=width).mean().to_numpy().T


def transform(d, variant="primary"):
    codes = tuple(d.iso.unique())
    years = np.sort(d.year.unique())

    def get(field):
        return (
            d.pivot(index="iso", columns="year", values=field)
            .loc[list(codes)]
            .to_numpy(dtype=float)
        )

    cpi = get("cpi")
    if np.any(cpi <= 0):
        raise ValueError("Nonpositive CPI")
    inflation = np.full_like(cpi, np.nan)
    inflation[:, 1:] = np.log(cpi[:, 1:] / cpi[:, :-1])
    nominal = np.stack([get("eq_tr"), get("bond_tr")], axis=-1)
    dividend = get("eq_dp")
    if variant == "unflagged":
        nominal[:, :, 0][get("eq_tr_interp") == 1] = np.nan
        dividend[get("eq_dp_interp") == 1] = np.nan
    if np.any(nominal <= -1.0):
        raise ValueError("Nonpositive asset gross return")
    real = (1.0 + nominal) / np.exp(inflation[:, :, None]) - 1.0
    if np.any(real <= -1.0):
        raise ValueError("Nonpositive real gross return")
    if variant in ("fill_zero", "fill_tail"):
        original = real.copy()
        observed = np.isfinite(original).all(axis=-1)
        for c in range(len(codes)):
            times = np.flatnonzero(observed[c])
            if len(times) < 2:
                continue
            for t in range(times[0] + 1, times[-1]):
                for j in range(2):
                    if not np.isfinite(original[c, t, j]):
                        real[c, t, j] = (
                            0.0
                            if variant == "fill_zero"
                            else np.nanquantile(original[:, :t, j], 0.05)
                        )
    past_inflation = trailing(inflation, 5)
    raw = np.stack(
        [
            np.log(np.where(dividend > 0, dividend, np.nan)),
            np.log1p(get("ltrate") / 100.0) - past_inflation,
            past_inflation,
            trailing(np.log1p(real[:, :, 0]), 10),
        ],
        axis=-1,
    )
    return Panel(real, standardize(raw), "R6", codes, int(years[0]))


def read_panel(variant="primary"):
    return transform(frame(), variant)


def segments(years):
    if not len(years):
        return []
    return [
        [int(block[0]), int(block[-1])]
        for block in np.split(years, np.flatnonzero(np.diff(years) > 1) + 1)
    ]


def eligibility(panel):
    valid = panel.valid
    history = np.cumsum(valid, axis=1)
    years = np.arange(panel.first, panel.last + 1)
    overview = {}
    details = []
    for h in HORIZONS:
        families = int((H == h).sum())
        t = np.flatnonzero((years >= 1890) & (years <= panel.last - h))
        past = (
            (history[:, t] >= 20)
            & (history[panel.us, t] >= 20)
            & (history[:, t].sum(axis=0) >= 200)
        )
        whole = history[:, t + h] - history[:, t] == h
        ok = past & whole
        origins = years[t[ok.any(axis=0)]]
        item = dict(
            h=h,
            families=families,
            countries=int(ok.any(axis=1).sum()),
            non_us=int(np.delete(ok, panel.us, axis=0).any(axis=1).sum()),
            first=int(origins.min()),
            last=int(origins.max()),
            pairs=int(ok.sum()),
            questions=int(ok.sum()) * families,
            first_outcome=int(origins.min() + 1),
            last_outcome=int(origins.max() + h),
        )
        overview[str(h)] = item
        for i, code in enumerate(panel.codes):
            for a, b in zip(ERA_EDGES[:-1], ERA_EDGES[1:], strict=True):
                era = (years[t] >= a) & (years[t] < b)
                if not era.any():
                    continue
                details.append(
                    dict(
                        country=code,
                        first=a,
                        last=b - 1,
                        h=h,
                        candidates=int(era.sum()) * families,
                        missing_window=int((era & ~whole[i]).sum()) * families,
                        insufficient_history=int((era & whole[i] & ~past[i]).sum()) * families,
                        eligible=int((era & ok[i]).sum()) * families,
                    )
                )
    return overview, details


def limits(data, field):
    col = data[field].dropna()
    result = dict(n=len(col), missing=int(data[field].isna().sum()))
    if len(col):
        result.update(
            median=float(col.median()),
            minimum=float(col.min()),
            maximum=float(col.max()),
            min_year=int(data.loc[col.idxmin(), "year"]),
            max_year=int(data.loc[col.idxmax(), "year"]),
        )
    return result


def audit(folder=Path("results/data_audit")):
    d = frame()
    panel = transform(d)
    fields = [*FIELDS, *(f for f in d.columns if f.endswith("_interp"))]
    d["real_equity"] = panel.returns[:, :, 0].ravel()
    d["real_bond"] = panel.returns[:, :, 1].ravel()
    fields += ["real_equity", "real_bond"]
    countries = {}
    years = np.arange(panel.first, panel.last + 1)
    for i, code in enumerate(panel.codes):
        rows = d.loc[d.iso == code]
        valid = panel.valid[i]
        countries[code] = dict(
            name=rows.country.iloc[0],
            valid=int(valid.sum()),
            first=int(years[valid][0]) if valid.any() else None,
            gaps=segments(years[~valid]),
            series={f: limits(rows, f) for f in fields},
            eras=[
                dict(first=a, last=b - 1, missing=int(((years >= a) & (years < b) & ~valid).sum()))
                for a, b in zip(ERA_EDGES[:-1], ERA_EDGES[1:], strict=True)
            ],
        )
    overview, details = eligibility(panel)
    checks = {
        "nominal_equity_fraction": 0 < d.eq_tr.median() < 0.5,
        "nominal_bond_fraction": 0 < d.bond_tr.median() < 0.3,
        "bill_fraction": 0 < d.bill_rate.median() < 0.3,
        "yield_fraction": 0 < d.eq_dp.median() < 0.3,
        "rates_percent": 1 < d.ltrate.median() < 20 and 1 < d.stir.median() < 20,
        "positive_gross": np.nanmin(panel.returns) > -1,
    }
    if not all(checks.values()):
        raise ValueError(checks)
    summary = dict(
        first=panel.first,
        last=panel.last,
        source_countries=len(panel.codes),
        observations=len(d),
        investable=int(panel.valid.sum()),
        excluded=int((~panel.valid).sum()),
        excluded_countries=[c for c, v in countries.items() if not v["valid"]],
        flags={f: int((d[f] == 1).sum()) for f in fields if f.endswith("_interp")},
        units=checks,
        eligible=overview,
        questions=sum(v["questions"] for v in overview.values()),
        extremes={f: limits(d, f) for f in fields},
    )
    save(folder / "summary.json", summary)
    save(folder / "coverage.json", countries)
    save(folder / "losses.json", details)
    return summary
