"""All simulation inputs are sliced at the forecast origin, before sampling."""

from dataclasses import dataclass

import numpy as np
from numba import njit

from . import SEED, hmm
from .engine import simulate

STREAM = {"TMC": 1, "USMC": 2, "WB": 3, "HMM": 4, "POOL": 5}
DEFAULT = tuple(STREAM)
CORE = ("TMC", "USMC", "WB")


@dataclass
class Issued:
    country: np.ndarray
    origin: np.ndarray
    probs: dict
    bounds: np.ndarray
    fits: list


def eligible(panel):
    count = panel.valid.cumsum(axis=1)
    years = panel.first + np.arange(count.shape[1])
    good = (count >= 20) & (count[panel.us] >= 20) & (count.sum(axis=0) >= 200) & (years >= 1890)
    time, country = np.nonzero(good.T)
    return country, years[time]


def block_pool(x):
    valid = np.isfinite(x).all(axis=-1)
    follows = np.zeros_like(valid)
    follows[:, :-1] = valid[:, 1:]
    return x[valid], follows[valid]


@njit(cache=True)
def _blocks(rng, x, follows, n, h, length):
    out = np.empty((n, h, 2))
    for i in range(n):
        j = 0
        for t in range(h):
            if t == 0 or not follows[j] or rng.random() < 1.0 / length:
                j = rng.integers(0, len(x))
            else:
                j += 1
            out[i, t, 0] = x[j, 0]
            out[i, t, 1] = x[j, 1]
    return out


def normal_fit(x):
    a = x[np.isfinite(x).all(axis=-1)]
    mu = a.mean(axis=0)
    cov = np.cov(a.T)
    if np.linalg.eigvalsh(cov)[0] < 1e-12:
        cov += 1e-12 * np.eye(2)
    return mu, np.linalg.cholesky(cov)


@njit(cache=True)
def _normal(rng, mu, chol, n, h):
    out = np.empty((n, h, 2))
    for i in range(n):
        for t in range(h):
            a, b = rng.standard_normal(), rng.standard_normal()
            out[i, t, 0] = np.expm1(mu[0] + a * chol[0, 0])
            out[i, t, 1] = np.expm1(mu[1] + (a * chol[1, 0] + b * chol[1, 1]))
    return out


@njit(cache=True)
def _switch(rng, initial, trans, mu, chol, n, h):
    out = np.empty((n, h, 2))
    for i in range(n):
        previous = 0
        for t in range(h):
            u = rng.random()
            state = 0
            while state + 1 < len(initial):
                u -= initial[state] if t == 0 else trans[previous, state]
                if u < 0:
                    break
                state += 1
            a, b = rng.standard_normal(), rng.standard_normal()
            out[i, t, 0] = np.expm1(mu[state, 0] + a * chol[state, 0, 0])
            out[i, t, 1] = np.expm1(mu[state, 1] + (a * chol[state, 1, 0] + b * chol[state, 1, 1]))
            previous = state
    return out


def issue(
    panel, paths=4000, methods=DEFAULT, block=5, states=2, fee=0.002, years=None, intervals=True
):
    """Issue every forecast passing backward eligibility, even if it will never resolve."""
    country, origin = eligible(panel)
    if years is not None:
        keep = np.isin(origin, years)
        country, origin = country[keep], origin[keep]
    probs = {name: np.empty((len(country), 51)) for name in methods}
    bounds = np.full((len(country), 2, 9), np.nan)
    fits = []
    model = None
    for year in np.unique(origin):
        t = year - panel.first + 1
        raw = panel.returns[:, :t]
        logs = np.log1p(raw)
        if "WB" in methods:
            pool, follows = block_pool(raw)
        if "HMM" in methods:
            vintage = year - year % 5
            if model is None or vintage != fits[-1]["year"]:
                model = hmm.fit(logs[:, : vintage - panel.first + 1], vintage, states)
                fits.append(
                    dict(
                        year=int(vintage),
                        likelihood=model.likelihood,
                        iterations=model.iterations,
                        means=model.means.tolist(),
                        transition=model.trans.tolist(),
                    )
                )
                chol = np.linalg.cholesky(model.cov)
        normals = {}
        if "USMC" in methods:
            normals["USMC"] = normal_fit(logs[panel.us])
        if "POOL" in methods:
            normals["POOL"] = normal_fit(logs)
        for i in np.flatnonzero(origin == year):
            c = country[i]
            if "TMC" in methods:
                normals["TMC"] = normal_fit(logs[c])
            for method in methods:
                rng = np.random.default_rng([SEED, STREAM[method], c, year])
                if method == "WB":
                    sample = _blocks(rng, pool, follows, paths, 30, block)
                elif method == "HMM":
                    initial = hmm.next_state(model, logs[c])
                    sample = _switch(rng, initial, model.trans, model.means, chol, paths, 30)
                else:
                    sample = _normal(rng, *normals[method], paths, 30)
                p, q = simulate(sample, fee, method == "WB" and intervals)
                probs[method][i] = p
                if q is not None:
                    bounds[i] = q
    return Issued(country, origin, probs, bounds, fits)
