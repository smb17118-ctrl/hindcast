import numpy as np
import pandas as pd
import pytest

from hindcast.data import eligibility, segments, transform


def fixture():
    df = pd.MultiIndex.from_product(
        [tuple("C" + str(i) for i in range(10)) + ("USA",), range(1870, 2021)],
        names=["iso", "year"],
    ).to_frame(index=False)
    df["cpi"] = 100.0 * 1.02 ** (df.year - 1870)
    df["eq_tr"] = 0.1
    df["bond_tr"] = 0.05
    df["eq_dp"] = 0.03
    df["ltrate"] = 4.0
    df["eq_dp_interp"] = df["eq_tr_interp"] = 0
    return df


def test_input_timing_and_extreme_units():
    d = fixture()
    d.loc[(d.iso == "C1") & (d.year == 1902), "eq_tr"] = np.nan
    d.loc[(d.iso == "C2") & (d.year == 1901), "eq_tr_interp"] = 1
    d.loc[d.iso == "C4", "eq_tr"] = np.nan
    d.loc[(d.iso == "USA") & (d.year == 1923), "cpi"] *= 1.0e9
    p = transform(d)
    assert np.isclose(p.returns[0, 20, 0], 1.1 / 1.02 - 1)
    assert p.returns[-1, 53, 1] > -1
    assert not p.valid[:, 0].any()
    assert not p.valid[1, 32] and p.valid[2, 31]
    assert not transform(d, "unflagged").valid[2, 31]
    assert np.isfinite(p.features).all()
    for method in ("fill_zero", "fill_tail"):
        a = transform(d, method)
        assert a.valid[1, 32] and not a.valid[4].any()
        assert np.isclose(a.returns[1, 32, 0], 0 if method == "fill_zero" else 1.1 / 1.02 - 1)
    small = transform(d.loc[d.year <= 1951])
    np.testing.assert_array_equal(small.features, p.through(1951).features)
    summary, details = eligibility(p)
    assert summary["10"]["countries"] == 10
    assert sum(s["questions"] for s in summary.values()) == sum(r["eligible"] for r in details)
    assert all(
        r["candidates"] == r["eligible"] + r["missing_window"] + r["insufficient_history"]
        for r in details
    )


def test_bad_gross_and_gaps():
    d = fixture()
    d.loc[30, "eq_tr"] = -1.0
    with pytest.raises(ValueError):
        transform(d)
    assert segments(np.array([1901, 1902, 1903, 1914])) == [[1901, 1903], [1914, 1914]]
