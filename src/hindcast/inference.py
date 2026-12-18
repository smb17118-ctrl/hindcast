"""Calendar summaries, not iid questions or independent decades."""

import numpy as np
from scipy.stats import t

from . import SEED
from .questions import weights

COMPARISONS = {
    "C1": ("TMC", "WB"),
    "C2": ("USMC", "WB"),
    "C3": ("WB", "HINDCAST"),
    "C4": ("CLIM", "HINDCAST"),
}


def groups(origin, h):
    """Backward groups of origins. Adjacent groups share outcome years."""
    if not len(origin):
        return np.empty(0, int)
    last = origin.max()
    group = (last - origin) // h
    oldest = group.max()
    if oldest and last - oldest * h - origin.min() + 1 < h / 3:
        group = np.minimum(group, oldest - 1)
    return group


def weighted_groups(group, values, w):
    den = np.bincount(group, weights=w)
    return np.bincount(group, weights=w * values)[den > 0] / den[den > 0]


def interval(means, level=0.95):
    if len(means) < 3:
        return [None, None]
    radius = t.ppf((1 + level) / 2, len(means) - 1) * np.std(means, ddof=1) / np.sqrt(len(means))
    return [float(np.mean(means) - radius), float(np.mean(means) + radius)]


def naive(country, origin, d, w, seed, reps=1999):
    """Independent draws of countries and aligned ten-origin blocks.

    Ignores dependence across block boundaries. Resample weighted questions
    in Cartesian products, center fluctuations at the group estimate later.
    """
    rng = np.random.default_rng([SEED, 33, seed])
    _, c = np.unique(country, return_inverse=True)
    _, b = np.unique((origin.max() - origin) // 10, return_inverse=True)
    nc, nb = c.max() + 1, b.max() + 1
    i = c * nb + b
    count = np.bincount(i, weights=w, minlength=nc * nb).reshape(nc, nb)
    sums = np.bincount(i, weights=d * w, minlength=nc * nb).reshape(nc, nb)
    a = rng.multinomial(nc, np.ones(nc) / nc, size=reps)
    b = rng.multinomial(nb, np.ones(nb) / nb, size=reps)
    den = ((a @ count) * b).sum(axis=1)
    num = ((a @ sums) * b).sum(axis=1)
    return num[den > 0] / den[den > 0] - sums.sum() / count.sum()


def summarize(country, origin, d, h, level, seed, bootstrap=True):
    w = weights(country, origin)
    grp = groups(origin, h)
    means = weighted_groups(grp, d, w)
    m = float(means.mean())
    lo, hi = interval(means, level)
    phases = (origin.max() - origin) % h
    phase_means = weighted_groups(phases, d, w)
    verdict = "Inconclusive"
    if len(means) < 3:
        verdict = "Not testable"
    elif len(phase_means) == h:
        if lo > 0 and phase_means.min() > 0:
            verdict = "Supported"
        if hi < 0 and phase_means.max() < 0:
            verdict = "Contradicted"
    entry = dict(
        n=len(d),
        countries=len(np.unique(country)),
        q=len(means),
        mean=m,
        groups=means.tolist(),
        origins=[
            [int(origin[grp == j].min()), int(origin[grp == j].max())] for j in np.unique(grp)
        ],
        phases=phase_means.tolist(),
        phase_ids=np.unique(phases).tolist(),
        level=level,
        interval=[lo, hi],
        verdict=verdict,
    )
    if bootstrap:
        centered = naive(country, origin, d, w, seed)
        tail = (1.0 - level) / 2
        entry["naive"] = (m + np.quantile(centered, [tail, 1 - tail])).tolist()
    return entry


def comparisons(q, learning, us, level=0.95, bootstrap=True):
    result = {}
    horizon = q.horizon
    for h in (10, 20, 30):
        for j, (key, (a, b)) in enumerate(COMPARISONS.items()):
            selected = q.resolved & (horizon == h)
            if key == "C2":
                selected &= q.country != us
            if key in ("C3", "C4"):
                selected &= learning.post
            y = q.y[selected]
            diff = (q.probs[a][selected] - y) ** 2 - (q.probs[b][selected] - y) ** 2
            result[f"{key}-{h}"] = dict(
                comparison=key,
                horizon=h,
                first=a,
                second=b,
                **summarize(
                    q.country[selected], q.origin[selected], diff, h, level, h + j, bootstrap
                ),
            )
    return result
