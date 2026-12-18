"""Simulation study. The reference stream never enters a forecast or a fit."""

import os
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import numpy as np
from scipy.special import expit, logit

from . import SEED
from .engine import HORIZONS, H, path_table
from .files import save
from .forecasters import CORE, _normal, issue
from .inference import comparisons, groups, interval, naive, weighted_groups
from .learn import sequential
from .questions import questions, weights
from .worlds import MU, SIGMA, WORLD_NAMES, synthetic

ROOT = Path("results/design_study")
N_SEEDS = 20
N_COVER = 300


def oracle(stream, n):
    rng = np.random.default_rng([SEED, stream])
    hits = np.zeros(51)
    for j in range(0, n, 10000):
        sample = _normal(rng, MU, np.linalg.cholesky(SIGMA), min(10000, n - j), 30)
        hits += path_table(sample)[0].sum(axis=0)
    return hits / n


def expected_delta(plus, minus, truth):
    return (plus - truth) ** 2 - (minus - truth) ** 2


def _coverage(name, seed, p, truth):
    panel = synthetic(name, seed)
    raw = np.pad(panel.returns, ((0, 0), (0, 20), (0, 0)))
    starts = np.arange(1890, 2011)
    histories = raw[:, starts[:, None] - 1870 + 1 + np.arange(30)]
    y = path_table(histories.reshape(-1, 30, 2))[0].reshape(18, len(starts), 51)
    plus, minus = expit(logit(p) + 0.5), expit(logit(p) - 0.5)
    row = {"world": name, "seed": seed, "cells": {}}
    for h in HORIZONS:
        cut = starts <= 2020 - h
        fam = H == h
        country = np.repeat(np.arange(18), cut.sum())
        origin = np.tile(starts[cut], 18)
        group = groups(origin, h)
        hits = y[:, cut][:, :, fam].reshape(-1, fam.sum())
        w = np.ones(len(country))
        for j, (stat, d, target) in enumerate(
            [
                ("gap", hits - p[fam], (truth - p)[fam]),
                (
                    "shift",
                    expected_delta(plus[fam], minus[fam], hits),
                    expected_delta(plus, minus, truth)[fam],
                ),
            ]
        ):
            values = d.mean(axis=1)
            means = weighted_groups(group, values, w)
            estimate = means.mean()
            noise = naive(country, origin, values, w, 1000 * seed + 10 * h + j, 999)
            cell = {"mean": estimate, "target": target.mean()}
            for level in (0.95, 0.99):
                tail = (1 - level) / 2
                bounds = interval(means, level)
                alt = estimate + np.quantile(noise, [tail, 1.0 - tail])
                for label, pair in (("t", bounds), ("naive", alt)):
                    cell[f"{label}{round(level * 100)}"] = bool(
                        pair[0] <= cell["target"] <= pair[1]
                    )
            row["cells"][f"{stat}-{h}"] = cell
    return row


def _world(name, seed, paths, p):
    panel = synthetic(name, seed)
    issued = issue(panel, paths, CORE, years=range(1890, 2011), intervals=False)
    q = questions(panel, issued)
    model = sequential(q, grid=True, gbm=False)
    if name in ("IID", "GLOBAL"):
        q.probs["ORACLE"] = p[q.family]
    result = {"seed": seed, "world": name, "paths": paths, "scores": {}}
    sel = q.resolved
    y = q.y[sel]
    w = weights(q.country[sel], q.origin[sel])
    for key, est in q.probs.items():
        prob = est[sel]
        score = np.average((y - prob) ** 2, weights=w)
        high = sel & (est >= 0.9)
        stats = {"brier": score, "high_n": int(high.sum())}
        if high.any():
            wh = weights(q.country[high], q.origin[high])
            stats.update(
                high_forecast=np.average(est[high], weights=wh),
                high_observed=np.average(q.y[high], weights=wh),
            )
        result["scores"][key] = stats
    # Both candidate gates are archived. Only the predeclared rule selects one.
    for k in (0.2, 1.0):
        if k == 1.0:
            model = sequential(q, k=1.0, gbm=False)
        cells = comparisons(q, model, panel.us, bootstrap=False)
        result[str(k)] = {
            key: {
                "mean": v["mean"],
                "groups": v["groups"],
                "min_phase": min(v["phases"]),
                "max_phase": max(v["phases"]),
            }
            for key, v in cells.items()
        }
    return result


def _diagnose(worlds, k, level):
    result = {}
    for key in worlds[0][str(k)]:
        cells = [r[str(k)][key] for r in worlds]
        effects = np.array([cell["mean"] for cell in cells])
        target = (effects.sum() - effects) / (len(effects) - 1)
        lo, hi = np.array([interval(c["groups"], level) for c in cells]).T
        same_up = np.array([c["min_phase"] > 0 for c in cells])
        same_down = np.array([c["max_phase"] < 0 for c in cells])
        result[key] = dict(
            effect=effects.mean(),
            sd=effects.std(ddof=1),
            positive=(effects > 0).mean(),
            loo_inclusion=((lo <= target) & (hi >= target)).mean(),
            excludes_zero=((lo > 0) | (hi < 0)).mean(),
            supported=((lo > 0) & same_up).mean(),
            contradicted=((hi < 0) & same_down).mean(),
        )
    return result


def aggregate(runs, coverage):
    instrument = {}
    for name in ("IID", "GLOBAL"):
        sub = [row["cells"] for row in coverage if row["world"] == name]
        instrument[name] = {}
        for key in sub[0]:
            rows = [v[key] for v in sub]
            means = np.array([r["mean"] for r in rows])
            stats = {field: np.mean([r[field] for r in rows]) for field in rows[0]}
            stats["sd"] = means.std(ddof=1)
            stats["mcse"] = stats["sd"] / np.sqrt(len(rows))
            stats["worlds"] = len(rows)
            for label in ["t95", "naive95", "t99", "naive99"]:
                stats[label + "_se"] = np.sqrt(stats[label] * (1 - stats[label]) / len(rows))
            instrument[name][key] = stats
    level = 0.99 if min(s["t95"] for s in instrument["GLOBAL"].values()) < 0.88 else 0.95
    scores = {}
    for name in WORLD_NAMES:
        sub = [r["scores"] for r in runs if r["world"] == name]
        scores[name] = {}
        for method in sub[0]:
            values = np.array([r[method]["brier"] - r["WB"]["brier"] for r in sub])
            scores[name][method] = {
                key: np.mean([r[method][key] for r in sub if key in r[method]])
                for key in sub[0][method]
            }
            scores[name][method].update(change=values.mean(), change_sd=values.std(ddof=1))
    k = (
        1.0
        if any(scores[name]["HINDCAST"]["change"] > 0.001 for name in ("REGIME", "IID"))
        else 0.2
    )
    diagnostics = {
        name: _diagnose([r for r in runs if r["world"] == name], k, level) for name in WORLD_NAMES
    }
    return dict(
        seed=SEED,
        worlds_per_type=len(runs) // 4,
        paths=runs[0]["paths"],
        S1=instrument,
        S2_S3=scores,
        k=k,
        level=level,
        diagnostics=diagnostics,
    )


def execute(folder, quick=False, workers=None, partial=False):
    start = time.perf_counter()
    n = 2 if quick else N_SEEDS
    paths = 120 if quick else 4000
    n_coverage = 4 if quick else N_COVER
    n_ref = 40000 if quick else 2000000
    workers = workers or min(6, os.cpu_count() or 1)
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    p = oracle(50, 200000)
    truth = oracle(51, n_ref)
    save(
        folder / "oracle.json",
        dict(
            p=p,
            paths=200000,
            reference=truth,
            reference_paths=n_ref,
            reference_se=np.sqrt(truth * (1 - truth) / n_ref),
        ),
    )
    print(f"Oracle ready, {workers} workers. Synthetic outcomes only.", flush=True)
    runs = []
    coverage = []
    with ProcessPoolExecutor(workers) as pool:
        tasks = []
        for seed in range(n_coverage):
            for name in ("IID", "GLOBAL"):
                tasks.append(pool.submit(_coverage, name, 1000 + seed, p, truth))
            if partial:
                break
        for seed in range(n):
            for name in WORLD_NAMES:
                if partial and (name, seed) not in {("PRED", 1), ("IID", 0)}:
                    continue
                tasks.append(pool.submit(_world, name, seed, paths, p))
        for job in as_completed(tasks):
            entry = job.result()
            if "cells" in entry:
                coverage.append(entry)
                if len(coverage) % 100 == 0:
                    print(f"S1 {len(coverage)} worlds", flush=True)
            else:
                runs.append(entry)
                key = f"{entry['world']}-{entry['seed']:02d}"
                save(folder / "seeds" / f"{key}.json", entry, compact=True)
                print(f"S2/S3 {len(runs)}  {key}  {time.perf_counter() - start:.1f} s", flush=True)
    coverage.sort(key=lambda v: (v["world"], v["seed"]))
    runs.sort(key=lambda v: (v["world"], v["seed"]))
    save(folder / "coverage.json", coverage, compact=True)
    if not partial:
        summary = aggregate(runs, coverage)
        save(folder / "summary.json", summary)
        print(f"Selected k={summary['k']}, diagnostic level={summary['level']}", flush=True)
    print(f"Study finished in {time.perf_counter() - start:.1f} s", flush=True)
