"""Fixed real cash flows at the start of each year. Rates are fractions."""

from dataclasses import dataclass

import numpy as np
from numba import njit

FEE = 0.002
SHARES = (0.3, 0.6, 0.9)
HORIZONS = (10, 20, 30)
SPENDS = (0.03, 0.04, 0.05, 0.06)
GOALS = (0.0, 0.02, 0.04)


@dataclass(frozen=True, slots=True)
class Family:
    kind: str
    years: int
    share: float
    rate: float

    @property
    def key(self):
        return f"{self.kind}-{self.years}-{round(self.share * 100)}-{round(self.rate * 100)}"


FAMILIES = tuple(
    Family(mode, h, s, r)
    for mode, horizons, rates in (("spend", (20, 30), SPENDS), ("save", HORIZONS, GOALS))
    for h in horizons
    for s in SHARES
    for r in rates
)
H = np.array([f.years for f in FAMILIES])
SHARE = np.array([f.share for f in FAMILIES])
RATE = np.array([f.rate for f in FAMILIES])
SAVE = np.array([f.kind == "save" for f in FAMILIES])


def fv_multiple(g, years):
    return 1.0 if abs(g) < 1.0e-12 else (1 + g) * np.expm1(years * np.log1p(g)) / (years * g)


def growth(returns, share, fee=FEE):
    returns = np.asarray(returns, float)
    return (1 + (share * returns[..., 0] + (1 - share) * returns[..., 1])) * (1 - fee)


def spend_down(returns, share, rate, fee=FEE):
    factors = growth(returns, share, fee)
    wealth = np.ones(factors.shape[:-1])
    years = np.zeros_like(wealth, dtype=int)
    for factor in np.moveaxis(factors, -1, 0):
        after = wealth - rate
        paid = after >= -1.0e-12
        years += paid
        wealth = np.where(after > 1e-12, after, 0.0) * factor
    return years == factors.shape[-1], years, wealth


def save_up(returns, share, fee=FEE):
    factors = growth(returns, share, fee)
    wealth = np.zeros(factors.shape[:-1])
    for factor in np.moveaxis(factors, -1, 0):
        wealth = (wealth + 1.0) * factor
    return wealth / factors.shape[-1]


_TARGETS = np.array([[fv_multiple(g, h) for g in GOALS] for h in HORIZONS])


@njit(cache=True)
def path_table(returns, fee=FEE):
    """One pass over each path. Column order exactly matches FAMILIES.

    Nine unrounded savings multiples per path suffice for every target.
    A paid last withdrawal counts even when it leaves zero wealth.
    """
    n = len(returns)
    hit = np.empty((n, 51), np.bool_)
    multiples = np.empty((n, 9))
    for i in range(n):
        for j in range(3):
            w = SHARES[j]
            a = b = c = d = 1.0
            saved = 0.0
            for t in range(30):
                f = (1.0 + (w * returns[i, t, 0] + (1.0 - w) * returns[i, t, 1])) * (1.0 - fee)
                saved = (saved + 1.0) * f
                a = (a - 0.03) * f
                b = (b - 0.04) * f
                c = (c - 0.05) * f
                d = (d - 0.06) * f
                if t == 9 or t == 19 or t == 29:
                    group = t // 10
                    index = group * 3 + j
                    m = saved / (t + 1)
                    multiples[i, index] = m
                    for k in range(3):
                        hit[i, 24 + index * 3 + k] = m >= _TARGETS[group, k]
                    if group > 0:
                        base = (group - 1) * 12 + j * 4
                        # Below zero a path cannot recover with positive withdrawals.
                        hit[i, base] = a >= -1e-12 * f
                        hit[i, base + 1] = b >= -1e-12 * f
                        hit[i, base + 2] = c >= -1e-12 * f
                        hit[i, base + 3] = d >= -1e-12 * f
    return hit, multiples


def simulate(returns, fee=FEE, intervals=False):
    if returns.shape[1:] != (30, 2):
        raise ValueError("simulation requires 30 annual pairs")
    hits, multiples = path_table(returns, fee)
    p = (hits.sum(axis=0) + 0.5) / (len(returns) + 1)
    q = None
    if intervals:
        q = np.quantile(np.log(multiples), [0.1, 0.9], axis=0)
    return p, q
