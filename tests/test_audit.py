"""Check the supplied workbook strictly through metadata and predictors."""

import numpy as np

from hindcast.data import eligibility, read_panel
from hindcast.files import load
from hindcast.forecasters import eligible
from hindcast.guard import checked_inputs
from hindcast.register import registration_ok


def test_source_availability():
    panel = read_panel()
    summary = load("results/data_audit/summary.json")
    assert panel.last == summary["last"]
    assert np.isfinite(panel.features).all()
    assert np.sum(panel.valid) == summary["investable"]
    assert eligibility(panel)[0] == summary["eligible"]
    assert not set(np.array(panel.codes)[eligible(panel)[0]]) & set(summary["excluded_countries"])
    for variant in ("fill_zero", "fill_tail", "unflagged"):
        alternative = read_panel(variant)
        assert not alternative.valid[~panel.valid.any(axis=1)].any()
        if variant == "unflagged":
            assert alternative.valid.sum() <= panel.valid.sum()
        else:
            assert alternative.valid.sum() >= panel.valid.sum()


def test_frozen_claims():
    checked_inputs()
    assert registration_ok()
