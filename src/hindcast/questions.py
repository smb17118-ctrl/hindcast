"""Issuance precedes resolution. Dummy rows are independent of any real answer."""

from dataclasses import dataclass

import numpy as np

from . import SEED
from .engine import HORIZONS, H, path_table
from .worlds import WORLD_NAMES


@dataclass
class Questions:
    country: np.ndarray
    origin: np.ndarray
    family: np.ndarray
    features: np.ndarray
    y: np.ndarray
    log_m: np.ndarray
    bounds: np.ndarray
    probs: dict

    @property
    def horizon(self):
        return H[self.family]

    @property
    def resolved(self):
        return np.isfinite(self.y)


def weights(country, origin):
    if len(origin) == 0:
        return np.empty(0)
    key = country * 10000 + origin
    return 1.0 / np.bincount(key)[key]


def usable(origin, horizon, now):
    return origin + horizon <= now


def _outcomes(windows, fee):
    hits, m = path_table(windows, fee)
    return hits.astype(float), np.log(m)


def questions(panel, issued, *, dummy=False, permit=None, fee=0.002):
    c, t = issued.country, issued.origin
    if not dummy and panel.source not in WORLD_NAMES:
        from .guard import authorize

        authorize(permit)
    start = t - panel.first + 1
    # Gaps and unobserved future years are unresolved, never recorded as failures.
    ix = start[:, None] + np.arange(30)
    valid = np.pad(panel.valid, ((0, 0), (0, 30)))[c[:, None], ix]
    complete = np.logical_and.accumulate(valid, axis=1)
    if dummy:
        # Two independent streams for binary and continuous smoke tests.
        hits = np.empty((len(c), 51))
        log_m = np.empty((len(c), 9))
        for j, (country, year) in enumerate(zip(c, t, strict=True)):
            hits[j] = np.random.default_rng([SEED, 91, country, year]).integers(2, size=51)
            log_m[j] = np.random.default_rng([SEED, 92, country, year]).normal(size=9)
    else:
        filled = np.pad(panel.returns, ((0, 0), (0, 30), (0, 0)))
        windows = np.where(valid[:, :, None], filled[c[:, None], ix], 0.0)
        hits, log_m = _outcomes(windows, fee)
    hits[~complete[:, H - 1]] = np.nan
    log_m[~complete[:, np.repeat(HORIZONS, 3) - 1]] = np.nan
    return Questions(
        np.repeat(c, 51),
        np.repeat(t, 51),
        np.tile(np.arange(51), len(c)),
        np.repeat(panel.features[c, t - panel.first], 51, axis=0),
        hits.ravel(),
        log_m,
        issued.bounds,
        {k: v.ravel() for k, v in issued.probs.items()},
    )
