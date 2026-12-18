"""Publish answer-free browser inputs, historical lookups and parity fixtures."""

from pathlib import Path

import numpy as np

from .data import read_panel
from .engine import save_up, spend_down
from .files import encode, load
from .forecasters import _blocks, _normal, block_pool, normal_fit


def _parity(panel, mu, chol):
    rng = np.random.default_rng(20261217)
    x, follows = block_pool(panel.returns)
    vectors = []
    for n, w, r, fee in (
        (30, 0.6, 0.04, 0.002),
        (20, 0.3, 0.06, 0.01),
        (10, 0.9, 0.03, 0),
        (40, 1.0, 0.035, 0.005),
        (5, 0.0, 0.02, 0.002),
    ):
        row = x[rng.integers(len(x), size=n)].round(11)
        ok, years, remaining = spend_down(row, w, r, fee)
        vectors.append(
            dict(
                data=row,
                w=w,
                r=r,
                fee=fee,
                ok=bool(ok),
                years=int(years),
                remaining=round(float(remaining), 12),
                multiple=round(float(save_up(row, w, fee)), 12),
            )
        )
    probs = []
    for sampler in ("WB", "USMC"):
        for j, (years, w, ratio, kind) in enumerate(
            [
                (30, 0.6, 0.04, "spend"),
                (30, 0.6, 200000 / 3600, "save"),
                (20, 0.3, 0.06, "spend"),
                (10, 0.9, 12.0, "save"),
            ]
        ):
            sim = np.random.default_rng([20261217, 88, j])
            sample = (
                _blocks(sim, x, follows, 20000, years, 5)
                if sampler == "WB"
                else _normal(sim, mu, chol, 20000, years)
            )
            if kind == "spend":
                y = spend_down(sample, w, ratio)[0]
            else:
                y = save_up(sample, w) * years >= ratio
            probs.append(
                dict(
                    sampler=sampler,
                    kind=kind,
                    years=years,
                    w=w,
                    ratio=ratio,
                    p=(y.sum() + 0.5) / 20001,
                )
            )
    return dict(vectors=vectors, probs=probs)


def assets(c):
    root = Path("web/public/data")
    audit = c["pre"]["audit"]
    panel = read_panel()
    mu, chol = normal_fit(np.log1p(panel.returns[panel.us]))
    countries = load("results/data_audit/coverage.json")
    core = {"hash": c["hash"], "license": "JST R6 · CC BY-NC-SA 4.0"}
    grid = {
        k: {part: v[part] for part in ("verdict", "mean", "q", "sentence", "n")}
        for k, v in c["comparisons"].items()
    }
    intro = dict(
        **core,
        grid=grid,
        repo=c["repo"],
        site=c["site"],
        origin=panel.last,
        start=panel.first,
        first=audit["eligible"]["10"]["first"],
        size=len(panel.codes),
        countries={code: countries[code]["name"] for code in panel.codes},
        covered=audit["eligible"]["30"]["countries"],
        n=audit["questions"],
        names=c["names"],
        gate=c["latest"],
        settings=c["protocol"],
        counts=c["counts"],
        run=c["run"],
        high=c["high"],
        language=c["language"],
    )
    yield Path("web/src/generated/study.json"), encode(intro, True)
    yield (
        root / "returns.json",
        encode(
            dict(
                **core,
                mu=mu.round(13),
                chol=chol.round(13),
                markets=[
                    dict(
                        code=code,
                        name=countries[code]["name"],
                        rows=[
                            p.round(11).tolist() if np.isfinite(p).all() else None
                            for p in panel.returns[j]
                        ],
                    )
                    for j, code in enumerate(panel.codes)
                ],
            ),
            True,
        ),
    )
    yield (
        root / "bands.json",
        encode(dict(**core, receipts=c["detail"]["receipts"], ranges=c["detail"]["ranges"]), True),
    )
    yield (
        root / "evidence.json",
        encode(
            dict(
                **core,
                detail=c["detail"],
                grid=c["comparisons"],
                robust=c["robustness"],
                design=c["pre"]["design"],
                audit=audit,
            ),
            True,
        ),
    )
    yield root / "origins.json", encode(dict(**core, rows=c["history"]), True)
    yield Path("web/tests/parity.json"), encode(dict(**core, **_parity(panel, mu, chol)), True)
