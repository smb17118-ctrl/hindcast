from dataclasses import replace

import numpy as np
import pytest

from hindcast.forecasters import issue
from hindcast.learn import sequential
from hindcast.questions import questions
from hindcast.scoring import adjustment, bands, ranges, scores
from hindcast.worlds import synthetic


@pytest.fixture(scope="module")
def sample():
    p = synthetic("GLOBAL", 71)
    issued = issue(p, 44, ("WB",), years=range(1890, 2021, 2))
    q = questions(p, issued)
    sequential(q, gbm=False)
    return q


def test_decomposition(sample):
    for row in scores(sample, sample.resolved).values():
        assert (
            abs(row["binned"] - (row["uncertainty"] + row["reliability"] - row["resolution"]))
            < 1e-12
        )
        assert abs(row["brier"] - row["binned"] - row["residual"]) < 1e-12


def test_range_support(sample):
    report = ranges(sample)
    for h in (10, 20, 30):
        row = report[str(h)]
        n = int((sample.resolved & (sample.horizon == h) & (sample.family >= 24)).sum())
        assert row["total"] == row["available"] == n // 3
        assert row["adjusted"]["coverage"] >= row["raw"]["coverage"]
        assert row["adjusted"]["width"] >= row["raw"]["width"]
    assert adjustment(np.arange(99)) is None
    assert adjustment(np.arange(100)) == 80
    assert adjustment(np.repeat(-1.0, 100)) == 0.0


def test_no_future_range_labels(sample):
    # Deployment through this pseudo-origin may use exactly the labels ending by then.
    keep = sample.origin[::51] <= 1970
    small = replace(
        sample,
        origin=sample.origin[np.repeat(keep, 51)],
        log_m=sample.log_m[keep].copy(),
        bounds=sample.bounds[keep],
    )
    old = ranges(small)
    for j, h in enumerate((10, 20, 30)):
        small.log_m[small.origin[::51] + h > 1970, 3 * j : 3 * j + 3] = -999.0
        assert ranges(small)[str(h)]["latest"] == old[str(h)]["latest"]


def test_band_support_and_same_sample(sample):
    q = sample
    mask = q.resolved & (q.horizon == 20)
    fake = replace(q, probs={"method": np.full_like(q.y, 0.96)})
    enough = bands(fake, mask, 20, ["method"])[9]
    assert enough["supported"] and enough["n"] == mask.sum()
    assert abs(enough["forecast"] - 0.96) < 1e-12
    assert abs(enough["gap_pp"] - (enough["observed"] - 0.96) * 100) < 1e-10
    one = bands(fake, mask & (q.origin >= 1981), 20, ["method"])[9]
    assert not one["supported"] and "observed" not in one
    tiny = np.zeros_like(mask)
    tiny[np.flatnonzero(mask)[:40]] = True
    tiny[np.flatnonzero(mask)[-59:]] = True
    sparse = bands(fake, tiny, 20, ["method"])[9]
    assert sparse["n"] == 99 and not sparse["supported"] and "observed" not in sparse
    tiny[np.flatnonzero(mask)[40:50]] = True
    allowed = bands(fake, tiny, 20, ["method"])[9]
    assert allowed["supported"]
    tiny[np.flatnonzero(mask)[:21]] = False
    excluded = bands(fake, tiny, 20, ["method"])[9]
    assert excluded["raw_n"] == 88 and excluded["n"] == 59
