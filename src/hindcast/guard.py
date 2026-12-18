"""Only a verified, frozen run may read historical outcomes."""

import os
import platform
import secrets
import subprocess
from datetime import UTC, datetime
from pathlib import Path

from . import SEED
from .files import load, save, sha

TAG = "prereg-v1"
REMOTE = "https://github.com/smb17118-ctrl/hindcast.git"
RESULT = Path("results/confirmatory")
RECORD = Path("results/run_manifest.json")
LOCK = Path(".git/hindcast-unblind")
FREEZE = Path("data/frozen.json")
RAW = "data/raw/JSTdatasetR6.xlsx"

_TICKET = object()


def authorize(permit):
    if permit is not _TICKET:
        raise PermissionError("Historical outcomes locked. A verified freeze is required.")


def git(*args):
    return subprocess.check_output(["git", *args], text=True, encoding="utf8").strip()


def insist(test, message):
    if not test:
        raise PermissionError(message)


def fixed_files():
    modules = "__init__ data design engine files forecasters guard hmm inference learn pipeline questions scoring worlds".split()
    return [
        RAW,
        "data/manifest.json",
        "pyproject.toml",
        "uv.lock",
        "PREREGISTRATION.md",
        "templates/language.json",
        "results/design_study/summary.json",
        *[f"src/hindcast/{module}.py" for module in modules],
    ]


def frozen_hashes():
    return {name: sha(name) for name in fixed_files()}


def checked_inputs():
    insist(FREEZE.is_file(), "Freeze inventory missing")
    insist(load(FREEZE) == frozen_hashes(), "Frozen source, data or configuration changed")
    insist(sha(RAW) == load("data/manifest.json")["sha256"], "R6 checksum changed")


def initial_check():
    insist(
        not RECORD.exists() and not RESULT.exists() and not LOCK.exists(),
        "First analysis already started. Use reproduce after publication.",
    )
    checked_inputs()
    insist(not git("status", "--porcelain"), "Work tree must be clean")
    insist(git("remote", "get-url", "origin") == REMOTE, "Unexpected repository")
    insist(git("cat-file", "-t", TAG) == "tag", "An annotated tag is required")
    commit = git("rev-parse", f"{TAG}^{{commit}}")
    insist(git("rev-parse", "HEAD") == commit, "HEAD must be exactly the freeze")
    annotated = git("rev-parse", f"refs/tags/{TAG}")
    refs = git(
        "ls-remote", "origin", "refs/heads/main", f"refs/tags/{TAG}", f"refs/tags/{TAG}^{{}}"
    )
    remote = {ref: oid for oid, ref in (line.split() for line in refs.splitlines())}
    insist(
        remote.get(f"refs/tags/{TAG}") == annotated
        and remote.get(f"refs/tags/{TAG}^{{}}") == commit
        and remote.get("refs/heads/main") == commit,
        "Remote tag or branch mismatch",
    )
    insist(
        not git("log", "--all", "-1", "--format=%H", "--", str(RECORD), str(RESULT)),
        "Prior output in history",
    )
    return commit, annotated


def replay_check():
    insist(RECORD.is_file(), "No archived analysis to reproduce")
    checked_inputs()
    run = load(RECORD)
    insist(
        run["unblindings"] == 1
        and run["tag"] == TAG
        and run["seed"] == SEED
        and run["inventory_sha256"] == sha(FREEZE)
        and run["data_sha256"] == sha(RAW)
        and run["lock_sha256"] == sha("uv.lock"),
        "Invalid original run record",
    )
    insist(run["outputs"] == output_hashes() and bool(run["outputs"]), "Archived results changed")
    if Path(".git").exists():
        insist(
            git("rev-parse", f"{TAG}^{{commit}}") == run["freeze_commit"]
            and git("rev-parse", f"refs/tags/{TAG}") == run["tag_object"],
            "Local freeze mismatch",
        )
        insist(
            git("rev-parse", f"{TAG}:data/frozen.json") == git("hash-object", str(FREEZE)),
            "Inventory differs from annotated tag",
        )
    return run


def output_hashes():
    return {p.name: sha(p) for p in sorted(RESULT.glob("*.json"))}


def check_worker(mode):
    if mode == "dummy":
        return None
    if mode == "initial":
        checked_inputs()
        insist(
            LOCK.is_file()
            and not RECORD.exists()
            and LOCK.read_text() == os.getenv("HINDCAST_RUN")
            and git("rev-parse", "HEAD") == git("rev-parse", f"{TAG}^{{commit}}"),
            "First-run lock denied",
        )
    elif mode == "reproduce":
        replay_check()
    else:
        raise PermissionError("Invalid mode")
    return _TICKET


def unblind(workers):
    from .pipeline import run

    commit, tag = initial_check()
    setup = load("results/design_study/summary.json")
    token = secrets.token_hex(24)
    with LOCK.open("x") as f:
        f.write(token)
    os.environ["HINDCAST_RUN"] = token
    started = datetime.now(UTC).isoformat()
    try:
        run(RESULT, setup["k"], setup["level"], "initial", workers)
        checked_inputs()
        insist(not RECORD.exists(), "Original record already exists")
        save(
            RECORD,
            dict(
                tag=TAG,
                tag_object=tag,
                freeze_commit=commit,
                unblindings=1,
                seed=SEED,
                started=started,
                finished=datetime.now(UTC).isoformat(),
                system=platform.system(),
                machine=platform.machine(),
                python=platform.python_version(),
                data_sha256=sha(RAW),
                lock_sha256=sha("uv.lock"),
                inventory_sha256=sha(FREEZE),
                outputs=output_hashes(),
            ),
        )
    finally:
        del os.environ["HINDCAST_RUN"]
