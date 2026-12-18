"""Offline replay into a disposable directory. Archived artifacts are read-only."""

import math
import platform
import tempfile
import time
from pathlib import Path

from . import design
from .files import load
from .guard import RESULT, replay_check
from .pipeline import run


def compare(a, b, tol, path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        if a.keys() != b.keys():
            yield f"{path} different fields {a.keys() ^ b.keys()}"
        for key in a:
            if key in b:
                yield from compare(a[key], b[key], tol, f"{path}/{key}")
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            yield f"{path} different lengths ({len(a)}, {len(b)})"
        for i, (left, right) in enumerate(zip(a, b, strict=False)):
            yield from compare(left, right, tol, f"{path}/{i}")
    elif type(a) is float and type(b) is float:
        if not math.isfinite(a) or not math.isfinite(b) or abs(a - b) > tol:
            yield f"{path} {a} != {b}"
    elif type(a) is not type(b) or a != b:
        yield f"{path} {a!r} != {b!r}"


def check_dir(original, replay, tol, partial=False):
    expected = {p.relative_to(original) for p in original.rglob("*.json")}
    if partial:
        expected = {
            Path("oracle.json"),
            Path("coverage.json"),
            Path("seeds/IID-00.json"),
            Path("seeds/PRED-01.json"),
        }
    actual = {p.relative_to(replay) for p in replay.rglob("*.json")}
    passed = expected == actual
    if not passed:
        print(f"FAIL inventory {expected ^ actual}")
    for path in sorted(expected & actual):
        a = load(original / path)
        if partial and path.name == "coverage.json":
            a = [v for v in a if v["seed"] == 1000]
        diffs = list(compare(a, load(replay / path), tol))
        if diffs:
            print(f"FAIL {path} | {len(diffs)} differences", *diffs[:6], sep="\n")
            passed = False
        else:
            print(f"PASS {path}")
    return passed


def reproduce(quick=False, workers=4):
    start = time.perf_counter()
    original = replay_check()
    same = (original["system"], original["machine"]) == (platform.system(), platform.machine())
    tol = 1e-6 if same else 1e-4
    print(
        f"Frozen commit {original['freeze_commit']} | absolute tolerance {tol:g} | exact verdicts",
        flush=True,
    )
    Path(".cache").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=".cache") as tmp:
        root = Path(tmp)
        setup = load(design.ROOT / "summary.json")
        run(root / "study", setup["k"], setup["level"], "reproduce", workers)
        study = check_dir(RESULT, root / "study", tol)
        design.execute(root / "simulated", workers=workers, partial=quick)
        simulated = check_dir(design.ROOT, root / "simulated", tol, partial=quick)
    replay_check()
    passed = study and simulated
    print(
        "PASS" if passed else "FAIL",
        "quick" if quick else "full",
        f"reproduction | {time.perf_counter() - start:.1f} s",
    )
    return passed
