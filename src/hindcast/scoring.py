"""Use the same observations and within-slice pair weights on both sides."""

import numpy as np
from scipy.special import xlogy

from .engine import HORIZONS, SAVE
from .inference import groups
from .questions import weights


def _weights(q, mask):
    return weights(q.country[mask], q.origin[mask])


def scores(q, mask):
    w = _weights(q, mask)
    y = q.y[mask]

    def avg(x):
        return np.average(x, weights=w)

    clim = avg((y - q.probs["CLIM"][mask]) ** 2)
    rate = avg(y)
    uncertainty = rate * (1.0 - rate)
    out = {}
    for key, prob in q.probs.items():
        p = prob[mask]
        clipped = p.clip(0.005, 0.995)
        brier = avg((p - y) ** 2)
        loss = -avg(xlogy(y, clipped) + xlogy(1.0 - y, 1.0 - clipped))
        rel = res = binned = 0.0
        bins = np.minimum((p * 10).astype(int), 9)
        for i in np.unique(bins):
            sel = bins == i
            share = w[sel].sum() / w.sum()
            observed = np.average(y[sel], weights=w[sel])
            forecast = np.average(p[sel], weights=w[sel])
            rel += share * (observed - forecast) ** 2
            res += share * (observed - rate) ** 2
            binned += share * np.average((y[sel] - forecast) ** 2, weights=w[sel])
        out[key] = dict(
            n=len(p),
            brier=brier,
            skill=1.0 - brier / clim if clim > 0 else None,
            log_loss=loss,
            uncertainty=uncertainty,
            reliability=rel,
            resolution=res,
            binned=binned,
            residual=brier - binned,
        )
    return out


def _pair(c, t, y, p):
    w = weights(c, t)
    avg = np.average(p, weights=w)
    actual = np.average(y, weights=w)
    return dict(
        n=len(y),
        pairs=int(round(w.sum())),
        forecast=avg,
        observed=actual,
        gap_pp=(actual - avg) * 100,
    )


def bands(q, mask, h, methods):
    """Use the horizon calendar, so a thin band cannot move group boundaries."""
    rows = []
    # Group assignment uses the complete common horizon sample.
    all_h = q.resolved & (q.horizon == h)
    masked = mask[all_h]
    t = q.origin[all_h]
    c = q.country[all_h]
    y = q.y[all_h]
    epoch = groups(t, h)
    for method in methods:
        p = q.probs[method][all_h]
        bin_id = np.minimum((p * 10).astype(int), 9)
        for b in range(10):
            eligible = masked & (bin_id == b)
            retained = eligible.copy()
            if b == 9:
                for e in np.unique(epoch[eligible]):
                    if (eligible & (epoch == e)).sum() < 30:
                        retained[epoch == e] = False
            periods = np.unique(epoch[retained])
            count = int(retained.sum())
            row = dict(
                method=method,
                h=h,
                band=b,
                n=count,
                raw_n=int(eligible.sum()),
                q=len(periods),
                supported=count >= 100 and len(periods) >= 2,
            )
            if row["supported"]:
                row.update(_pair(c[retained], t[retained], y[retained], p[retained]))
                row["periods"] = []
                for e in periods:
                    sel = retained & (epoch == e)
                    row["periods"].append(
                        dict(
                            group=int(e),
                            first=int(t[epoch == e].min()),
                            last=int(t[epoch == e].max()),
                            **_pair(c[sel], t[sel], y[sel], p[sel]),
                        )
                    )
                observed = [r["observed"] for r in row["periods"]]
                row["range"] = [min(observed), max(observed)]
            rows.append(row)
    return rows


def _summary(covered, width):
    return dict(n=len(covered), coverage=covered.mean(), width=width.mean())


def adjustment(samples):
    """Support is counted once per country, origin, horizon and share."""
    n = len(samples)
    if n < 100:
        return None
    idx = int(np.ceil(0.80 * (n + 1))) - 1
    return max(0.0, np.partition(samples, idx)[idx])


def ranges(q):
    table = {}
    year = q.origin[::51]
    for j, h in enumerate(HORIZONS):
        cols = slice(3 * j, 3 * j + 3)
        y = q.log_m[:, cols].ravel()
        lo = q.bounds[:, 0, cols].ravel()
        hi = q.bounds[:, 1, cols].ravel()
        error = np.maximum(lo - y, y - hi)
        t = np.repeat(year, 3)
        finite = np.isfinite(error)
        expansion = np.full_like(error, np.nan)
        available = 0
        latest = None
        for now in np.unique(t):
            samples = error[finite & (t + h <= now)]
            available = len(samples)
            latest = adjustment(samples)
            if latest is not None:
                expansion[t == now] = latest
        common = finite & np.isfinite(expansion)
        groups_h = groups(t[finite], h)
        epoch = np.full(len(t), -1)
        epoch[finite] = groups_h
        result = {"latest": latest, "available": available, "total": int(finite.sum())}
        for key, change in (("raw", np.zeros_like(y)), ("adjusted", expansion)):
            hit = error <= change
            width = hi - lo + 2.0 * change
            if not common.any():
                result[key] = None
                continue
            stats = _summary(hit[common], width[common])
            pieces = []
            for e in np.unique(epoch[common]):
                sel = common & (epoch == e)
                pieces.append(dict(group=int(e), **_summary(hit[sel], width[sel])))
            for field in ("coverage", "width"):
                values = [p[field] for p in pieces]
                stats[field + "_range"] = [min(values), max(values)]
            stats["groups"] = pieces
            result[key] = stats
        if finite.any():
            result["raw_full"] = _summary(error[finite] <= 0, (hi - lo)[finite])
        table[str(h)] = result
    return table


def describe(q, panel, learning):
    summary = {"all": scores(q, q.resolved)}
    by_plan = {}
    receipts = []
    calibration = []
    errors = []
    for label, mask in (
        ("US", q.country == panel.us),
        ("abroad", q.country != panel.us),
        ("post", learning.post),
    ):
        summary[label] = scores(q, q.resolved & mask)
    for h in HORIZONS:
        ok = q.resolved & (q.horizon == h)
        summary[str(h)] = scores(q, ok)
        calibration += bands(q, ok, h, q.probs)
        for kind, save in (("spend", False), ("save", True)):
            sub = ok & (SAVE[q.family] == save)
            if not sub.any():
                continue
            by_plan[f"{kind}-{h}"] = scores(q, sub)
            receipts.extend(dict(kind=kind, **r) for r in bands(q, sub, h, ("HINDCAST", "USMC")))
        epoch = groups(q.origin[ok], h)
        for e in np.unique(epoch):
            active = epoch == e
            for c in np.unique(q.country[ok][active]):
                idx = np.flatnonzero(ok)[active & (q.country[ok] == c)]
                w = _weights(q, idx)
                errors.append(
                    dict(
                        h=h,
                        group=int(e),
                        country=panel.codes[c],
                        n=len(idx),
                        first=int(q.origin[ok][active].min()),
                        last=int(q.origin[ok][active].max()),
                        brier={
                            method: np.average((q.y[idx] - forecast[idx]) ** 2, weights=w)
                            for method, forecast in q.probs.items()
                        },
                    )
                )
    return dict(
        scores=summary,
        plans=by_plan,
        receipts=receipts,
        bands=calibration,
        errors=errors,
        ranges=ranges(q),
        coefficients=learning.records,
    )
