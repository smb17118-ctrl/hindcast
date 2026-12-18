import numpy as np
import pytest
from scipy.special import expit, logit

from hindcast.design import expected_delta
from hindcast.inference import groups, interval, naive, summarize
from hindcast.learn import logistic
from hindcast.questions import usable, weights


@pytest.mark.parametrize(("h", "n"), [(10, 12), (20, 6), (30, 4)])
def test_backwards(h, n):
    t = np.arange(1890, 2021 - h)
    g = groups(t, h)
    assert np.unique(g).size == n
    assert list(t[g == n - 1]) == list(range(1890, 1901))
    assert np.all(t[g == 0] == np.arange(2021 - 2 * h, 2021 - h))
    assert interval([1, 2]) == [None, None]


def test_controls():
    c = np.array([0, 0, 0, 1, 1])
    t = np.array([1900, 1900, 1900, 1900, 1900])
    np.testing.assert_allclose(weights(c, t), [1 / 3, 1 / 3, 1 / 3, 1 / 2, 1 / 2])
    seen = usable(t, np.array([10, 10, 20, 20, 30]), 1920)
    assert seen.tolist() == [True, True, True, True, False]
    np.testing.assert_allclose(weights(c[seen], t[seen]), [1 / 3, 1 / 3, 1 / 3, 1.0])


def test_spaced_origin_conflict():
    t = np.arange(1891, 2011)
    c = np.zeros_like(t)
    d = np.ones_like(t, dtype=float)
    d[t % 10 == 0] = -2
    cell = summarize(c, t, d, 10, 0.95, 1)
    assert cell["interval"][0] > 0
    assert cell["verdict"] == "Inconclusive"
    assert summarize(c, t, abs(d), 10, 0.95, 1)["verdict"] == "Supported"
    assert summarize(c, t, -abs(d), 10, 0.95, 1)["verdict"] == "Contradicted"
    assert summarize(c[:20], t[:20], d[:20], 10, 0.95, 1)["verdict"] == "Not testable"
    np.testing.assert_array_equal(naive(c, t, d, abs(d), 7), naive(c, t, d, abs(d), 7))


def test_shift_truth():
    p = 0.8
    a, b = expit(logit(p) + 0.5), expit(logit(p) - 0.5)
    value = expected_delta(a, b, p)
    assert np.isclose(value, -0.0037717178876841137)
    assert np.isclose(value, p * ((1 - a) ** 2 - (1 - b) ** 2) + (1 - p) * (a * a - b * b))


def test_recalibration_overshoot():
    x = np.column_stack([np.ones(400), np.repeat([5.0, 7.0], 200)])
    y = np.tile([0.0, 0.0, 1.0, 0.0], 100)
    w = np.ones(400)
    pen = np.array([0.0, 0.4])
    target = np.array([0.0, 1.0])
    beta = logistic(x, y, w, pen, target=target)
    grad = x.T @ (expit(x @ beta) - y) + pen * (beta - target)
    assert max(abs(grad)) < 1e-8
