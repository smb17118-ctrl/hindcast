"""Exercise only the fixed README quickstart in a new, retained subdirectory.

Run from the repository root with Python 3.12. Never execute arbitrary Markdown.
Network access is required to clone the public repository and install dependencies.
"""

import os
import re
import shutil
import signal
import subprocess as sp
import tempfile
import time
from datetime import UTC, datetime
from pathlib import Path

URL = "https://github.com/smb17118-ctrl/hindcast.git"
RESEARCH = [
    f"git clone {URL} && cd hindcast",
    "uv sync",
    "uv run hindcast demo",
    "uv run hindcast reproduce --quick",
]
OPTIONAL = ["cd web && npm ci && npm run dev"]
LOG = Path("docs/checks/quickstart.txt")


def quickstart(markdown):
    section = markdown.split("## Quickstart\n", 1)[1].split("\n## ", 1)[0]
    snippets = re.findall(r"^```sh\n(.*?)\n```$", section, flags=re.M | re.S)
    return [s.splitlines() for s in snippets]


def main():
    root = Path.cwd()
    if quickstart((root / "README.md").read_text(encoding="utf8")) != [RESEARCH, OPTIONAL]:
        raise ValueError("README instructions changed. Review them before updating this test.")
    cache = root / ".cache" / "first-run"
    cache.mkdir(parents=True, exist_ok=True)
    where = Path(tempfile.mkdtemp(prefix="trial-", dir=cache))
    if not where.resolve().is_relative_to(root.resolve()):
        raise RuntimeError("Expected a new directory under the current checkout")
    target = where / "hindcast"
    env = os.environ.copy()
    for key in ("VIRTUAL_ENV", "UV_PROJECT_ENVIRONMENT", "PYTHONPATH", "NODE_PATH"):
        env.pop(key, None)
    env.update(
        {"NO_COLOR": "1", "PYTHONUTF8": "1", "PYTHONUNBUFFERED": "1", "GIT_TERMINAL_PROMPT": "0"}
    )
    began = time.monotonic()
    lines = [
        "Clean checkout test · " + datetime.now(UTC).isoformat(timespec="seconds"),
        "The working tree, virtual environment and node_modules started empty.",
        "Existing package caches and installed toolchains were allowed.",
        "Selected output only. Absolute machine paths and package progress are omitted.",
        "",
    ]

    def run(args, cwd=target, timeout=1800):
        print("$", *args, flush=True)
        executable = shutil.which(args[0])
        if not executable:
            raise ValueError(args[0] + " is required")
        with (where / "transcript.log").open("ab") as out:
            result = sp.run(
                [executable, *args[1:]],
                cwd=cwd,
                env=env,
                stdout=sp.PIPE,
                stderr=sp.STDOUT,
                timeout=timeout,
            )
            out.write((" ".join(args) + "\n").encode())
            out.write(result.stdout)
        if result.returncode:
            print("See", where / "transcript.log")
            raise RuntimeError("Exit code " + str(result.returncode))
        return result.stdout.decode("utf8", errors="replace").strip()

    lines.append("$ " + RESEARCH[0])
    run(["git", "clone", URL], where)
    head = run(["git", "rev-parse", "HEAD"])
    if not re.fullmatch("[a-f0-9]{40}", head):
        raise ValueError(head)
    lines.append("PASS clone " + head)
    if (target / ".venv").exists() or (target / "web/node_modules").exists():
        raise ValueError("Environments are not empty")
    if quickstart((target / "README.md").read_text(encoding="utf8")) != [RESEARCH, OPTIONAL]:
        raise ValueError("Instructions differ on the remote")
    for cmd in RESEARCH[1:]:
        lines.append("$ " + cmd)
        started = time.monotonic()
        report = run(cmd.split())
        if cmd.endswith("--quick"):
            if "PASS quick reproduction" not in report or "FAIL " in report:
                raise ValueError("Quick replay did not pass")
            lines.extend(line for line in report.splitlines() if line.startswith("PASS "))
        elif cmd.endswith("demo"):
            lines.extend(
                line
                for line in report.splitlines()[:8]
                if len(line) < 200 and not re.search(r"[/\\]", line)
            )
        lines.append(f"PASS exit 0 in {time.monotonic() - started:.1f} seconds")
    web = target / "web"
    lines.append("$ " + OPTIONAL[0])
    run(["npm", "ci"], web)
    lines.append("PASS npm ci")
    log = where / "server.log"
    options = (
        {"creationflags": sp.CREATE_NEW_PROCESS_GROUP}
        if os.name == "nt"
        else {"start_new_session": True}
    )
    with log.open("wb") as stdout:
        server = sp.Popen(
            [shutil.which("npm"), "run", "dev"],
            cwd=web,
            env=env,
            stdout=stdout,
            stderr=sp.STDOUT,
            **options,
        )
        try:
            limit = time.monotonic() + 150
            while time.monotonic() < limit and server.poll() is None:
                out = re.sub(
                    r"\x1b\[[0-9;]*m", "", log.read_text(encoding="utf-8", errors="replace")
                )
                found = re.search(r"http://127\.0\.0\.1:\d+/hindcast/", out)
                if found:
                    report = run(["node", "checks/quickstart.mjs", found[0]], web, 180)
                    if "PASS development server" not in report:
                        raise ValueError("Browser checks missing")
                    lines.extend(line for line in report.splitlines() if line.startswith("PASS "))
                    break
                time.sleep(0.5)
            else:
                raise RuntimeError(f"The optional server failed. See {log}")
        finally:
            if server.poll() is None:
                if os.name == "nt":
                    # Shut down only the specific process group this test started.
                    sp.run(
                        ["taskkill", "/PID", str(server.pid), "/T", "/F"],
                        check=True,
                        capture_output=True,
                    )
                else:
                    os.killpg(server.pid, signal.SIGTERM)
                server.wait(timeout=15)
    if run(["git", "status", "--porcelain"]):
        raise ValueError("The quickstart changed the cloned tree")
    lines.extend(
        [
            "PASS no tracked changes or unignored files",
            f"PASS clean checkout in {time.monotonic() - began:.1f} seconds",
            "",
        ]
    )
    portable = "\n".join(lines)
    if re.search(r"(?i)(?<![a-z])[a-z]:[/\\]|/users/|/home/|_token=|gh[pousr]_", portable):
        raise ValueError("Nonportable or sensitive log")
    LOG.write_bytes(portable.encode())
    print(portable, flush=True)


if __name__ == "__main__":
    main()
