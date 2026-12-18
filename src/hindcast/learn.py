"""Sequential learning on labels whose last calendar year has passed."""

from dataclasses import dataclass

import numpy as np
from numba import njit
from scipy.special import expit, logit

from . import SEED
from .engine import RATE, SAVE, SHARE, H
from .questions import usable, weights

BURN = 300


@dataclass
class Learning:
    post: np.ndarray
    gate: np.ndarray
    records: list


@njit(cache=True)
def _differentiate(x, y, w, beta, offset):
    k = x.shape[1]
    info = np.zeros((k, k))
    grad = np.zeros(k)
    for i in range(len(y)):
        eta = offset[i]
        for j in range(k):
            eta += x[i, j] * beta[j]
        p = 1.0 / (1.0 + np.exp(-eta))
        d = w[i] * (p - y[i])
        v = w[i] * p * (1.0 - p)
        for a in range(k):
            grad[a] += x[i, a] * d
            for b in range(a + 1):
                info[a, b] += x[i, a] * x[i, b] * v
    for a in range(k):
        for b in range(a):
            info[b, a] = info[a, b]
    return grad, info


def logistic(x, y, w, penalty, offset=0.0, target=None):
    """Newton fit of the weighted ridge objective. No approximately pinned columns."""
    if target is None:
        target = np.zeros(x.shape[1])
    beta = target.copy()
    if np.isscalar(offset):
        offset = np.full(len(y), float(offset))
    w = w / w.mean()
    diag = np.diag(penalty) + np.eye(len(beta)) * 1.0e-9
    for _ in range(100):
        grad, info = _differentiate(x, y, w, beta, offset)
        step = np.linalg.solve(info + diag, grad + penalty * (beta - target))
        # A poorly calibrated base forecast can make the first Newton update
        # overshoot. Bound the change to any training logit, not the solution.
        scale = 1.0
        if np.max(np.abs(step)) > 0.05:
            scale = max(1.0, float(np.max(np.abs(x @ step))))
        beta -= step / scale
        if np.max(np.abs(step)) < 1e-9:
            break
    if not np.isfinite(beta).all() or np.max(np.abs(step)) >= 1e-9:
        raise ArithmeticError("Invalid coefficients")
    return beta


def _fit_gbm(x, y, w):
    from sklearn.ensemble import HistGradientBoostingClassifier

    return HistGradientBoostingClassifier(
        max_depth=3,
        learning_rate=0.05,
        max_iter=150,
        min_samples_leaf=40,
        l2_regularization=1.0,
        random_state=SEED,
        early_stopping=False,
    ).fit(x, y, sample_weight=w / w.mean())


def sequential(q, k=0.2, *, grid=False, gbm=True):
    """All stored features and WB forecasts are their original vintage."""
    fam = q.family
    base = q.probs["WB"]
    x = logit(base)
    rec = np.column_stack((np.ones(len(base)), x))
    post = np.zeros(len(base), bool)
    gate = np.zeros(len(base), bool)
    if gbm:
        gbx = np.column_stack((x, q.features, H[fam], SHARE[fam], RATE[fam], SAVE[fam]))
        tree = None
    variations = {"TILT": k}
    if grid:
        variations.update({"TILT05": 0.05, "TILT100": 1.0})
    for name in ["CLIM", "RECAL", "HINDCAST", *variations, *(["GBM"] if gbm else [])]:
        q.probs[name] = base.copy()
    records = []
    horizon = H[fam]
    saving = SAVE[fam]
    ready = q.resolved
    for year in np.unique(q.origin):
        now = q.origin == year
        train = ready & usable(q.origin, horizon, year)
        size = np.bincount(fam[train], minlength=51)
        wins = np.bincount(fam[train], weights=q.y[train], minlength=51)
        q.probs["CLIM"][now] = ((wins + 1) / (size + 2))[fam[now]]
        if gbm and year % 5 == 0 and train.sum() >= BURN and np.ptp(q.y[train]) > 0:
            tree = _fit_gbm(gbx[train], q.y[train], weights(q.country[train], q.origin[train]))
        if gbm and tree is not None:
            q.probs["GBM"][now] = tree.predict_proba(gbx[now])[:, 1]
        for kind, flag in (("save", True), ("spend", False)):
            used = np.flatnonzero(train & (saving == flag))
            cur = np.flatnonzero(now & (saving == flag))
            n = len(used)
            y = q.y[used]
            row = dict(
                year=int(year),
                kind=kind,
                n=n,
                gate=False,
                eligible=0,
                delta=None,
                gamma=[0.0] * q.features.shape[1],
                recal=[0.0, 1.0],
                fitted=False,
            )
            records.append(row)
            if n < BURN or np.ptp(y) == 0:
                continue
            post[cur] = True
            row["fitted"] = True
            w = weights(q.country[used], q.origin[used])
            beta = logistic(
                rec[used], y, w, np.array([0.0, 0.001 * n]), target=np.array([0.0, 1.0])
            )
            q.probs["RECAL"][cur] = expit(rec[cur] @ beta)
            row["recal"] = beta.tolist()
            z = q.features[used]
            for name, strength in variations.items():
                gamma = logistic(z, y, w, np.full(z.shape[1], strength * n), offset=x[used])
                adjustment = q.features[cur] @ gamma
                q.probs[name][cur] = np.where(
                    adjustment == 0.0, base[cur], expit(x[cur] + adjustment)
                )
                if name == "TILT":
                    row["gamma"] = gamma.tolist()
            history = used[post[used]]
            row["eligible"] = len(history)
            if len(history) < BURN:
                continue
            wh = weights(q.country[history], q.origin[history])
            diff = (q.probs["TILT"][history] - q.y[history]) ** 2 - (
                base[history] - q.y[history]
            ) ** 2
            row["delta"] = float(np.average(diff, weights=wh))
            if row["delta"] < 0:
                row["gate"] = True
                gate[cur] = True
                q.probs["HINDCAST"][cur] = q.probs["TILT"][cur]
    return Learning(post, gate, records)
