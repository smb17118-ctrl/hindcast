"""Snapshot the latest completed push before publishing the report.

Usage: uv run python tools/release_record.py
Requires gh access to the public workflow logs. The only retained log lines
are exact filenames and the duration of the replay. No runner details are saved.
"""

import re
import subprocess as sp

from hindcast.files import save
from hindcast.guard import git
from hindcast.provenance import RELEASE, REPO, STEPS, hosted_run, remote_refs, replay_ok, require


def main():
    head = remote_refs()
    require(head == git("rev-parse", "HEAD"), "Record a build from its checkout")
    job = hosted_run(head)
    log = sp.check_output(
        ["gh", "run", "view", str(job["id"]), "--repo", REPO, "--log"],
        encoding="utf8",
        errors="replace",
        timeout=180,
    )
    replay = {}
    for name in ("research", "container"):
        prefix = f"{name}\t{STEPS[name][-1]}\t"
        lines = []
        for line in log.splitlines():
            if not line.startswith(prefix):
                continue
            hit = re.search(r" (PASS (?:[\w/-]+\.json|quick reproduction \| [\d.]+ s))$", line)
            if hit:
                lines.append(hit[1])
        require(replay_ok("\n".join(lines), quick=True), f"Missing replay log for {name}")
        replay[name] = lines
    job["replay"] = replay
    save(RELEASE, job)
    print(RELEASE, job["url"], job["head"])


if __name__ == "__main__":
    main()
