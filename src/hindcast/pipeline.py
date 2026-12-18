"""Issue first, resolve second, refit as of each year, then summarize."""

import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from .engine import FAMILIES, FEE
from .files import save
from .forecasters import CORE, DEFAULT, issue
from .inference import comparisons
from .learn import sequential
from .questions import questions
from .scoring import describe, scores
from .worlds import synthetic

VARIANTS = (
    "fee0",
    "fee1",
    "block3",
    "block10",
    "paths2000",
    "paths8000",
    "fill_zero",
    "fill_tail",
    "unflagged",
    "states3",
)
CANONICAL = (("spend", 30, 0.6, 0.04), ("save", 20, 0.6, 0.02))


def trace(q, panel, learning):
    history = []
    forward = []
    for kind, h, w, r in CANONICAL:
        f = next(
            i
            for i, v in enumerate(FAMILIES)
            if (v.kind, v.years, v.share, v.rate) == (kind, h, w, r)
        )
        for i in np.flatnonzero((q.family == f) & (q.resolved | (q.origin == panel.last))):
            row = dict(
                country=panel.codes[q.country[i]],
                year=int(q.origin[i]),
                family=FAMILIES[f].key,
                kind=kind,
                resolves=int(q.origin[i] + h),
                gate=bool(learning.gate[i]),
                features=q.features[i].tolist(),
                p={key: p[i] for key, p in q.probs.items()},
            )
            if q.resolved[i]:
                history.append(dict(outcome=int(q.y[i]), **row))
            else:
                forward.append(row)
    return history, forward


def analyze(panel, k=0.2, level=0.95, paths=4000, *, dummy=False, permit=None):
    forecasts = issue(panel, paths, DEFAULT)
    q = questions(panel, forecasts, dummy=dummy, permit=permit)
    learn = sequential(q, k=k)
    detail = describe(q, panel, learn)
    table = comparisons(q, learn, panel.us, level)
    history, forward = trace(q, panel, learn)
    return dict(
        detail=detail,
        comparisons=table,
        hmm=forecasts.fits,
        history=history,
        forward=forward,
        protocol=dict(
            panel=panel.source, paths=paths, k=k, level=level, n=int(q.resolved.sum()), dummy=dummy
        ),
    )


def sensitivity(panel, label, k, level, *, dummy=False, permit=None, paths=4000):
    if label not in VARIANTS:
        raise ValueError(label)
    block = {"block3": 3, "block10": 10}.get(label, 5)
    fee = {"fee0": 0.0, "fee1": 0.01}.get(label, FEE)
    draws = {"paths2000": paths // 2, "paths8000": paths * 2}.get(label, paths)
    if label == "states3":
        issued = issue(panel, draws, ("HMM", "TMC"), states=3, intervals=False)
        q = questions(panel, issued, dummy=dummy, permit=permit)
        q.probs["CLIM"] = np.full(len(q.y), 0.5)
        # No base-rate comparison is reported in this isolated diagnostic.
        s = scores(q, q.resolved)
        return dict(n=int(q.resolved.sum()), brier={m: s[m]["brier"] for m in ("TMC", "HMM")})
    issued = issue(panel, draws, CORE, block=block, fee=fee, intervals=False)
    q = questions(panel, issued, dummy=dummy, permit=permit, fee=fee)
    model = sequential(q, k=k, gbm=False)
    comp = comparisons(q, model, panel.us, level, bootstrap=False)
    return dict(
        n=int(q.resolved.sum()),
        brier={m: s["brier"] for m, s in scores(q, q.resolved).items()},
        effects={key: v["mean"] for key, v in comp.items()},
    )


def _worker(job):
    # Each subprocess validates its own inputs and execution permission.
    from .data import read_panel
    from .guard import check_worker

    label, k, level, mode, paths = job
    permit = check_worker(mode)
    panel = read_panel(label)
    start = time.perf_counter()
    if label == "primary":
        answer = analyze(panel, k, level, paths, dummy=mode == "dummy", permit=permit)
    else:
        answer = sensitivity(
            panel, label, k, level, paths=paths, dummy=mode == "dummy", permit=permit
        )
    print(f"{label} complete ({time.perf_counter() - start:.1f} s)", flush=True)
    return label, answer


def run(folder, k, level, mode, workers=4, paths=4000):
    """One output per protocol section. All sensitivity models are refit."""
    if mode not in {"dummy", "initial", "reproduce"}:
        raise ValueError(mode)
    folder = Path(folder)
    sentinel = "SCRAMBLED OUTCOMES, NOT RESULTS — INDEPENDENT DUMMY LABELS"
    folder.mkdir(exist_ok=True, parents=True)
    if mode == "dummy":
        (folder / "README.md").write_text(sentinel + "\n", encoding="utf8")
    robust = {}
    labels = [
        "primary",
        "paths8000",
        "states3",
        *[v for v in VARIANTS if v not in ("states3", "paths8000")],
    ]
    jobs = [(label, k, level, mode, paths) for label in labels]
    with ProcessPoolExecutor(workers) as pool:
        for label, data in pool.map(_worker, jobs):
            if label != "primary":
                robust[label] = data
                continue
            for key, section in data.items():
                if mode == "dummy" and key in ("history", "forward"):
                    continue
                save(
                    folder / f"{key}.json",
                    {"warning": sentinel, "data": section} if mode == "dummy" else section,
                    compact=key in ("detail", "history"),
                )
    save(
        folder / "robustness.json",
        {"warning": sentinel, "data": robust} if mode == "dummy" else robust,
    )


def demo():
    start = time.perf_counter()
    print("W-PRED · synthetic outcomes only · reduced simulation budget for speed", flush=True)
    result = analyze(synthetic("PRED", 30), paths=240)
    print(f"{result['protocol']['n']:,} overlapping questions. Weighted Brier, lower is better.")
    for method, score in result["detail"]["scores"]["all"].items():
        print(f"{method:<10} {score['brier']:.6f}")
    print("Second method benefits from a positive difference. Historical direction only.")
    for label, r in result["comparisons"].items():
        print(f"{label:<7} {r['mean']:+.5f}  {r['verdict']}")
    print(f"Educational tool. No investment advice. Elapsed {time.perf_counter() - start:.1f} s")
