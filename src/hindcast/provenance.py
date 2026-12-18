"""Check the public timeline and the specific hosted jobs behind a release.

The research pipeline never imports this module. Remote reads happen only for a
release check. A separate, pinned snapshot lets CI test the records offline.
"""

import json
import os
import re
import subprocess as sp
import urllib.request
from datetime import datetime
from pathlib import Path

from .files import load
from .guard import FREEZE, RECORD, REMOTE, RESULT, TAG, git, replay_check
from .verify import REPO

RELEASE = Path("docs/checks/release.json")
BASE = f"https://github.com/{REPO}"
API = f"https://api.github.com/repos/{REPO}/actions"
STEPS = {
    "research": (
        "Run uv run hindcast verify --milestone 8",
        "Run uv run hindcast reproduce --quick",
    ),
    "container": (
        "Run docker build -t hindcast .",
        "Run docker run --network none --rm hindcast",
    ),
    "pages": ("Deploy the tested site",),
    "live": ("Check deployed routes",),
}


def require(condition, description):
    if not condition:
        raise ValueError(description)


def timeline():
    """Require the registered object, complete history and a single output commit."""
    run = replay_check()
    freeze = run["freeze_commit"]
    require(git("rev-parse", "--is-shallow-repository") == "false", "Fetch full Git history")
    require(git("cat-file", "-t", TAG) == "tag", "Missing annotated freeze")
    tag_time = git("for-each-ref", "--format=%(taggerdate:iso-strict)", f"refs/tags/{TAG}")
    for path in ["PREREGISTRATION.md", FREEZE.as_posix()]:
        require(git("rev-parse", f"{TAG}:{path}") == git("hash-object", path), path)
        require(not git("log", "--format=%H", f"{TAG}..HEAD", "--", path), "Protocol edits")
    history = git("log", "--full-history", "--reverse", "--format=%H", "--", RESULT, RECORD)
    commits = history.splitlines()
    require(len(commits) == 1 and commits[0] != freeze, "Review all output commits")
    first = commits[0]
    require(git("rev-parse", first + "^") == freeze, "Results must follow registration")
    require(
        not git("ls-tree", "-r", TAG, "--", RESULT, RECORD)
        and git("rev-parse", f"{first}:{RECORD.as_posix()}") == git("hash-object", RECORD),
        "Original manifest or tag changed",
    )
    end = git("show", "-s", "--format=%cI", first)
    times = [datetime.fromisoformat(v) for v in (tag_time, run["started"], run["finished"], end)]
    require(times == sorted(times) and times[0] < times[1], "Unexpected timeline")
    require(Path("DEVIATIONS.md").read_text(encoding="utf8").strip(), "Missing change record")
    return first


def remote_refs():
    tag = f"refs/tags/{TAG}"
    text = sp.check_output(
        ["git", "ls-remote", REMOTE, "refs/heads/main", tag, tag + "^{}"],
        timeout=40,
        text=True,
        env={**os.environ, "GIT_TERMINAL_PROMPT": "0"},
    )
    refs = {name: oid for oid, name in (line.split() for line in text.splitlines())}
    run = load(RECORD)
    require(
        refs[tag] == run["tag_object"] and refs[tag + "^{}"] == run["freeze_commit"],
        "Remote tag mismatch",
    )
    return refs["refs/heads/main"]


def request(url):
    return urllib.request.Request(url, headers={"User-Agent": f"Hindcast/1.0 (+{BASE})"})


def fetch(path):
    """Two unauthenticated requests to the public workflow API per verification."""
    with urllib.request.urlopen(request(API + path), timeout=30) as response:
        return json.load(response)


def hosted_run(sha):
    query = "/workflows/ci.yml/runs?branch=main&event=push&per_page=1"
    run = fetch(query)["workflow_runs"][0]
    require(run["head_sha"] == sha, "Workflow is behind main")
    require(run["repository"]["full_name"] == REPO, "Unexpected provenance")
    jobs = fetch(f"/runs/{run['id']}/attempts/{run['run_attempt']}/jobs")["jobs"]
    result = {
        "id": run["id"],
        "url": run["html_url"],
        "head": run["head_sha"],
        "event": run["event"],
        "branch": run["head_branch"],
        "completed": run["updated_at"],
        "attempt": run["run_attempt"],
        "conclusion": run["conclusion"],
        "jobs": {
            job["name"]: {
                "url": job["html_url"],
                "status": job["conclusion"],
                "steps": {
                    step["name"]: step["conclusion"]
                    for step in job["steps"]
                    if step["name"] in STEPS.get(job["name"], ())
                },
            }
            for job in jobs
        },
    }
    check_jobs(result)
    return result


def check_jobs(record):
    url = f"{BASE}/actions/runs/{record['id']}"
    require(
        record["url"] == url and record["event"] == "push" and record["branch"] == "main",
        "Expected a push to main",
    )
    require(re.fullmatch("[0-9a-f]{40}", record["head"]), "Commit identifier")
    require(record["conclusion"] == "success" and record["attempt"] > 0, "CI is not green")
    require(set(record["jobs"]) == set(STEPS), "Incomplete workflow")
    for name, steps in STEPS.items():
        job = record["jobs"][name]
        require(re.fullmatch(re.escape(url) + r"/job/\d+", job["url"]), "Job link")
        require(job["status"] == "success", name)
        for step in steps:
            require(job["steps"].get(step) == "success", step)


def archived_run():
    record = load(RELEASE)
    check_jobs(record)
    require(
        git("merge-base", "HEAD", record["head"]) == record["head"],
        "Hosted build does not belong to this release",
    )
    require(
        not git(
            "diff",
            "--name-only",
            record["head"],
            "--",
            "Dockerfile",
            ".dockerignore",
            "data/frozen.json",
            "results/run_manifest.json",
            "src/hindcast/reproduce.py",
        ),
        "Archived container proof does not cover these inputs",
    )
    for key in ("research", "container"):
        lines = record["replay"][key]
        require(len(lines) == len(set(lines)) and replay_ok("\n".join(lines), quick=True), key)
    return record


def replay_ok(text, quick):
    outputs = set(load(RECORD)["outputs"])
    outputs.update({"coverage.json", "oracle.json"})
    if quick:
        outputs.update({"seeds/IID-00.json", "seeds/PRED-01.json"})
    else:
        folder = Path("results/design_study")
        outputs.update(path.relative_to(folder).as_posix() for path in folder.rglob("*.json"))
    tested = set(re.findall(r"PASS ([^ \n]+\.json)$", text.replace("\\", "/"), re.M))
    key = "quick" if quick else "full"
    duration = re.search(rf"PASS {key} reproduction \| ([\d.]+) s$", text, re.M)
    return (
        "FAIL" not in text and tested == outputs and duration is not None and float(duration[1]) > 0
    )
