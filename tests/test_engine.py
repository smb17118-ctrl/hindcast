import numpy as np
import pytest

from hindcast.engine import FAMILIES, fv_multiple, path_table, save_up, simulate, spend_down
from hindcast.worlds import WORLD_NAMES, standardize, synthetic


def test_zero():
    r = np.zeros((30, 2))
    assert spend_down(r, 0.6, 1 / 30, 0) == (True, 30, 0.0)
    assert spend_down(r, 0.6, 0.034, 0) == (False, 29, 0.0)
    assert save_up(r, 0.6, 0) == 1.0


def test_constant():
    for g, h, target in ((0.02, 30, 1.3793), (0.04, 30, 1.9443), (0.04, 10, 1.2486)):
        assert round(fv_multiple(g, h), 4) == target
        assert round(save_up(np.full((h, 2), g), 0.3, 0.0), 4) == target
    assert fv_multiple(0.0, 20) == 1.0


def test_batch_equivalence():
    rng = np.random.default_rng(44)
    r = np.expm1(rng.normal(-0.002, 0.23, (71, 30, 2)))
    hit, m = path_table(r)
    assert len({f.key for f in FAMILIES}) == 51
    for i, f in enumerate(FAMILIES):
        short = r[:, : f.years]
        if f.kind == "save":
            value = save_up(short, f.share)
            np.testing.assert_allclose(value, m[:, (i - 24) // 3], rtol=1.0e-13)
            truth = value >= fv_multiple(f.rate, f.years)
        else:
            truth = spend_down(short, f.share, f.rate)[0]
        assert np.array_equal(hit[:, i], truth)
        for j, row in enumerate(short):
            cash = 1.0 if f.kind == "spend" else 0.0
            for e, b in row:
                cash += 1.0 if f.kind == "save" else -f.rate
                cash *= (1 + e * f.share + b * (1 - f.share)) * 0.998
            assert hit[j, i] == (
                cash >= 0 if f.kind == "spend" else cash / f.years >= fv_multiple(f.rate, f.years)
            )
    p, limits = simulate(r, intervals=True)
    np.testing.assert_array_equal(p, (hit.sum(axis=0) + 0.5) / 72)
    assert np.all(limits[0] <= limits[1])


def test_first_withdrawal_precedes_return():
    assert spend_down(np.full((2, 2), 10.0), 0.6, 1.01, 0.0)[1] == 0
    assert spend_down(np.zeros((2, 2)), 0.6, 0.5, 0.0)[0]
    assert save_up(np.array([[1.0, 1.0], [0.0, 0.0]]), 0.6, 0.0) == 1.5


@pytest.mark.parametrize("name", WORLD_NAMES)
def test_worlds(name):
    p = synthetic(name, 55)
    assert p.returns.shape == (18, 151, 2)
    assert np.all(p.returns > -1)
    assert np.all(p.valid)
    np.testing.assert_array_equal(p.returns, synthetic(name, 55).returns)
    assert not np.array_equal(p.returns, synthetic(name, 56).returns)
    assert p.through(1911).last == 1911


def test_dependence_and_signal():
    def correlation(name):
        return np.corrcoef(synthetic(name).returns[:, :, 0])[np.triu_indices(18, 1)].mean()

    assert 0.3 < correlation("GLOBAL") < 0.7
    assert abs(correlation("IID")) < 0.1
    p = synthetic("PRED")
    assert np.corrcoef(p.features[:, :-1, 0].ravel(), p.returns[:, 1:, 0].ravel())[0, 1] > 0.06


def test_scale_causal():
    x = np.random.default_rng(15).normal(size=(3, 100, 4))
    x[:, 0] = np.nan
    z = standardize(x)
    assert not z[:, 0].any()
    np.testing.assert_array_equal(z[:, :50], standardize(x[:, :50]))
