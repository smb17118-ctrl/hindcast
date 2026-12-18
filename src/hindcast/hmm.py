"""Small Gaussian HMM for two-dimensional returns.

Scaled forward/backward probabilities avoid multiplying a full history of
densities. Each contiguous segment starts from a fresh initial distribution.
The E-step keeps transition counts, not a country-by-year cube of transitions.
"""

from dataclasses import dataclass

import numpy as np
from numba import njit

from . import SEED


@dataclass
class Model:
    initial: np.ndarray
    trans: np.ndarray
    means: np.ndarray
    cov: np.ndarray
    likelihood: float
    iterations: int


@njit(cache=True)
def forward_backward(x, starts, initial, trans, means, cov):
    n, k = len(x), len(initial)
    emit = np.empty((n, k))
    for s in range(k):
        a, b, d = cov[s, 0, 0], cov[s, 0, 1], cov[s, 1, 1]
        det = a * d - b * b
        norm = 1.0 / (2 * np.pi * np.sqrt(det))
        for i in range(n):
            u, v = x[i, 0] - means[s, 0], x[i, 1] - means[s, 1]
            emit[i, s] = max(
                1e-250, norm * np.exp(-0.5 * (d * u * u - 2 * b * u * v + a * v * v) / det)
            )
    alpha = np.empty((n, k))
    scale = np.zeros(n)
    ll = 0.0
    for i in range(n):
        for s in range(k):
            pr = initial[s]
            if not starts[i]:
                pr = 0.0
                for a0 in range(k):
                    pr += alpha[i - 1, a0] * trans[a0, s]
            alpha[i, s] = pr * emit[i, s]
            scale[i] += alpha[i, s]
        for s in range(k):
            alpha[i, s] /= scale[i]
        ll += np.log(scale[i])
    occ = np.zeros_like(alpha)
    counts = np.zeros_like(trans)
    future = np.ones(k)
    msg = np.ones(k)
    for i in range(n - 1, -1, -1):
        if i == n - 1 or starts[i + 1]:
            future[:] = 1.0
        else:
            for s in range(k):
                msg[s] = future[s] * emit[i + 1, s] / scale[i + 1]
            for s in range(k):
                future[s] = 0.0
                for r in range(k):
                    v = trans[s, r] * msg[r]
                    future[s] += v
                    counts[s, r] += alpha[i, s] * v
        for s in range(k):
            occ[i, s] = alpha[i, s] * future[s]
    return ll, alpha, occ, counts


def sequences(logs):
    mask = np.isfinite(logs).all(axis=-1)
    prev = np.zeros_like(mask)
    prev[:, 1:] = mask[:, :-1]
    return logs[mask], ~prev[mask]


def fit(logs, year, states=2, restarts=8, steps=80):
    x, starts = sequences(logs)
    if not len(x):
        raise ValueError("No observed sequence")
    winner = None
    jitter = np.eye(2) * 1e-6
    base = np.cov(x.T) + jitter
    for run in range(restarts):
        rng = np.random.default_rng([SEED, 15, states, year, run])
        p = np.full(states, 1.0 / states)
        stick = rng.uniform(0.55, 0.95)
        a = stick * np.eye(states) + (1.0 - stick) / states
        mu = x[rng.choice(len(x), size=states, replace=False)].copy()
        cov = np.tile(base, (states, 1, 1)) * rng.uniform(0.6, 1.4, (states, 1, 1))
        old = -np.inf
        for step in range(steps):
            ll, _, gamma, counts = forward_backward(x, starts, p, a, mu, cov)
            if abs(ll - old) < 1e-5 or step == steps - 1:
                break
            old = ll
            support = gamma.sum(axis=0)
            if support.min() < 3:
                break
            p = gamma[starts].sum(axis=0) + 1e-6
            p /= p.sum()
            a = counts + 1e-6
            a /= a.sum(axis=1, keepdims=True)
            mu = gamma.T @ x / support[:, None]
            for s in range(states):
                r = x - mu[s]
                cov[s] = (r.T * gamma[:, s]) @ r / support[s] + jitter
        if winner is None or ll > winner.likelihood:
            order = np.argsort(mu[:, 0])
            winner = Model(p[order], a[order][:, order], mu[order], cov[order], ll, step + 1)
    return winner


def next_state(model, history):
    valid = np.isfinite(history).all(axis=1)
    if not valid[-1]:
        return model.initial.copy()
    start = 0 if valid.all() else np.flatnonzero(~valid)[-1] + 1
    x = history[start:]
    _, alpha, _, _ = forward_backward(
        x, np.arange(len(x)) == 0, model.initial, model.trans, model.means, model.cov
    )
    return alpha[-1] @ model.trans
