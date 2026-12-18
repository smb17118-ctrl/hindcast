"""Fully specified synthetic panels. Independent streams for worlds and algorithms."""

from dataclasses import dataclass, replace

import numpy as np

from . import SEED

WORLD_NAMES = ("IID", "GLOBAL", "REGIME", "PRED")
COUNTRIES = (
    "AUS",
    "BEL",
    "CAN",
    "CHE",
    "DEU",
    "DNK",
    "ESP",
    "FIN",
    "FRA",
    "GBR",
    "IRL",
    "ITA",
    "JPN",
    "NLD",
    "NOR",
    "PRT",
    "SWE",
    "USA",
)
MU = np.array([0.045, 0.015])
CORR = np.array([[1.0, 0.2], [0.2, 1.0]])
SIGMA = CORR * np.outer([0.19, 0.09], [0.19, 0.09])


@dataclass(frozen=True)
class Panel:
    returns: np.ndarray  # countries x years x assets, simple real returns
    features: np.ndarray  # standardized using information available at each row
    source: str
    codes: tuple[str, ...] = COUNTRIES
    first: int = 1870

    @property
    def last(self):
        return self.first + self.returns.shape[1] - 1

    @property
    def valid(self):
        return np.isfinite(self.returns).all(axis=-1)

    @property
    def us(self):
        return self.codes.index("USA")

    def through(self, year):
        n = year - self.first + 1
        if not 1 <= n <= self.returns.shape[1]:
            raise ValueError("origin outside panel")
        return replace(
            self, returns=self.returns[:, :n].copy(), features=self.features[:, :n].copy()
        )


def standardize(x):
    """Expanding pooled population scale. Missing, constant or undefined → neutral."""
    z = np.zeros_like(x, dtype=float)
    for t in range(x.shape[1]):
        for k in range(x.shape[2]):
            past = x[:, : t + 1, k]
            obs = past[np.isfinite(past)]
            if len(obs) and (sd := obs.std()) > 1e-12:
                z[:, t, k] = np.nan_to_num((x[:, t, k] - obs.mean()) / sd).clip(-3, 3)
    return z


def _chain(rng, n, t, p, stay):
    u = rng.random((n, t))
    state = np.zeros(n, dtype=bool)
    hit = np.zeros_like(u, dtype=bool)
    for j in range(t):
        state = u[:, j] < np.where(state, stay, p)
        hit[:, j] = state
    return hit


def _ar(rng, n, t):
    out = rng.normal(0, 0.3, (n, t + 1))
    out[:, 0] /= np.sqrt(1 - 0.9**2)
    for j in range(1, t + 1):
        out[:, j] += 0.9 * out[:, j - 1]
    return out


def synthetic(name="IID", seed=0):
    n, t = 18, 151
    rng = np.random.default_rng([SEED, 100 + WORLD_NAMES.index(name), seed])
    eps = rng.standard_normal((n, t, 2)) @ np.linalg.cholesky(SIGMA).T
    signal = _ar(rng, n, t)
    lr = MU + eps
    if name == "GLOBAL":
        common = rng.standard_normal((1, t, 2)) @ np.linalg.cholesky(SIGMA).T
        lr = MU + (common + eps) / np.sqrt(2.0)
    elif name == "REGIME":
        global_event = _chain(rng, 1, t, 0.03, 0.8)
        disaster = (global_event & (rng.random((n, t)) < 0.7)) | _chain(rng, n, t, 0.02, 0.75)
        lr = np.where(disaster[..., None], [-0.16, -0.12] + eps * 1.8, [0.065, 0.022] + eps)
    elif name == "PRED":
        signal = 0.7 * (_ar(rng, 1, t) + signal)
        lr = MU + signal[:, :-1, None] * [0.035, 0.012] + eps * [0.17 / 0.19, 0.08 / 0.09]
    return Panel(np.expm1(lr), standardize(signal[:, 1:, None]), name)
