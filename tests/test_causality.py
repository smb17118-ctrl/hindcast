from dataclasses import replace

import numpy as np
import pytest

from hindcast import hmm
from hindcast.forecasters import _blocks, block_pool, issue
from hindcast.learn import sequential
from hindcast.questions import questions
from hindcast.worlds import synthetic


@pytest.fixture(scope="module")
def panel():
    p = synthetic("PRED", 77)
    return replace(
        p,
        returns=p.returns[:6].copy(),
        features=p.features[:6].copy(),
        codes=("A", "B", "C", "D", "E", "USA"),
    )


def test_gap():
    r = np.array(
        [
            [[0.1, 0.0], [0.2, 0.2], [np.nan, 0.0], [0.3, 0.0]],
            [[0.4, 0.0], [0.5, 0.0], [0.6, 0.0], [0.7, 0.0]],
        ]
    )
    x, flags = block_pool(r)
    assert flags.tolist() == [True, False, False, True, True, True, False]
    _, starts = hmm.sequences(r)
    assert starts.tolist() == [True, False, True, True, False, False, False]
    paths = _blocks(np.random.default_rng(112), x, flags, 200, 30, 1e30)
    a, b = paths[:, :-1, 0], paths[:, 1:, 0]
    assert np.all(b[a == 0.1] == 0.2) and np.all(b[a == 0.5] == 0.6)
    assert np.unique(b[a == 0.2]).size == len(x)


def test_forward_backward_by_enumeration():
    from itertools import product

    from scipy.stats import multivariate_normal

    x = np.array([[0.2, 0.1], [-0.2, 0.3], [0.2, -0.2]])
    prior = np.array([0.55, 0.45])
    a = np.array([[0.85, 0.15], [0.3, 0.7]])
    mu = np.array([[0.1, 0.2], [-0.1, 0.1]])
    cov = np.array([np.eye(2) * 0.1, np.eye(2) * 0.2])
    ll, alpha, gamma, trans = hmm.forward_backward(
        x, np.array([True, False, False]), prior, a, mu, cov
    )
    prob = 0.0
    z = np.zeros((3, 2))
    counts = np.zeros((2, 2))
    for seq in product(range(2), repeat=3):
        mass = prior[seq[0]]
        for i, s in enumerate(seq):
            mass *= multivariate_normal.pdf(x[i], mean=mu[s], cov=cov[s])
            if i:
                mass *= a[seq[i - 1], s]
        prob += mass
        for i, s in enumerate(seq):
            z[i, s] += mass
            if i:
                counts[seq[i - 1], s] += mass
    np.testing.assert_allclose(ll, np.log(prob), atol=1.0e-12)
    np.testing.assert_allclose(gamma, z / prob, atol=1.0e-12)
    np.testing.assert_allclose(alpha[-1], gamma[-1], atol=1.0e-12)
    np.testing.assert_allclose(trans, counts / prob, atol=1.0e-12)


def test_hmm_order_and_reset(panel):
    logs = np.log1p(panel.returns)
    for k in [2, 3]:
        model = hmm.fit(logs, 2020, k)
        assert (np.diff(model.means[:, 0]) >= 0).all()
        assert np.isfinite(model.likelihood)
        np.testing.assert_allclose(model.trans.sum(axis=1), 1.0)
        gapped = logs[0].copy()
        gapped[50] = np.nan
        np.testing.assert_array_equal(
            hmm.next_state(model, gapped), hmm.next_state(model, gapped[51:])
        )
        np.testing.assert_array_equal(hmm.next_state(model, gapped[:51]), model.initial)


def test_dummy_never_calls_truth(panel, monkeypatch):
    blinded = replace(panel, source="R6")
    out = issue(blinded, 40, methods=("WB",), years=[1960, 1961])
    copy = blinded.returns.copy()

    def forbidden(*_args):
        pytest.fail("real scorer reached")

    monkeypatch.setattr("hindcast.questions._outcomes", forbidden)
    with pytest.raises(PermissionError):
        questions(blinded, out)
    with pytest.raises(PermissionError):
        questions(blinded, out, permit=object())
    a = questions(blinded, out, dummy=True)
    b = questions(replace(blinded, returns=copy * 0.4), out, dummy=True)
    np.testing.assert_array_equal(a.y, b.y)
    np.testing.assert_array_equal(a.log_m, b.log_m)
    np.testing.assert_array_equal(copy, blinded.returns)
    assert np.ptp(a.y) == 1.0


def test_every_forecast_is_prefix_invariant(panel):
    cutoff = 1962
    rng = np.random.default_rng(992)
    mutated = replace(panel, returns=panel.returns.copy(), features=panel.features.copy())
    j = cutoff - panel.first + 1
    mutated.returns[:, j:] = rng.uniform(-0.5, 0.5, mutated.returns[:, j:].shape)
    mutated.returns[1:3, j + 3 : j + 20] = np.nan
    mutated.features[:, j:] = 42.0
    selected = range(1904, cutoff + 1)

    def run(p, invert=False):
        issued = issue(p, 36, years=selected)
        q = questions(p, issued)
        if invert:
            hidden = (q.origin + q.horizon > cutoff) & q.resolved
            q.y[hidden] = 1.0 - q.y[hidden]
        layer = sequential(q, grid=True)
        assert layer.post[q.origin == cutoff].all()
        return {**q.probs, "post": layer.post, "gate": layer.gate, "bounds": q.bounds}

    base = run(panel)
    assert set(base) >= {
        "CLIM",
        "TMC",
        "USMC",
        "WB",
        "HMM",
        "POOL",
        "RECAL",
        "GBM",
        "TILT",
        "HINDCAST",
    }
    for p, invert in [
        (panel.through(cutoff), False),
        (mutated, False),
        (panel, True),
        (panel, False),
    ]:
        other = run(p, invert)
        for name in base:
            np.testing.assert_array_equal(base[name], other[name], err_msg=name)


def test_order_and_path_coupling(panel):
    a = issue(panel, 80, methods=("WB", "TMC"), years=[1951])
    b = issue(panel, 80, methods=("TMC", "WB"), years=[1951])
    for key in a.probs:
        np.testing.assert_array_equal(a.probs[key], b.probs[key])


def test_gate_and_base_rate(panel):
    q = questions(panel, issue(panel, 60, methods=("WB",), years=range(1904, 1975)))
    layer = sequential(q, gbm=False)
    np.testing.assert_array_equal(
        q.probs["HINDCAST"], np.where(layer.gate, q.probs["TILT"], q.probs["WB"])
    )
    for row in layer.records:
        assert row["gate"] == (row["eligible"] >= 300 and row["delta"] < 0)
    for now in [1914, 1935, 1955]:
        idx = (q.origin == now) & (q.family == 24)
        seen = (q.origin + q.horizon <= now) & (q.family == 24) & q.resolved
        assert np.all(q.probs["CLIM"][idx] == (1 + q.y[seen].sum()) / (2 + seen.sum()))
