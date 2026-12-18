"""Release checks. Remote access is deliberate and restricted to preflight/release."""

import shutil
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

REPO = "smb17118-ctrl/hindcast"
DATA_URL = "https://www.macrohistory.net/app/download/9834512569/JSTdatasetR6.xlsx?t=1763503850"


def executable(name, *args):
    return subprocess.run(
        [shutil.which(name) or name, *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=30,
    )


def probe(url):
    try:
        request = urllib.request.Request(
            url, headers={"User-Agent": "Hindcast/1.0 (+https://github.com/smb17118-ctrl/hindcast)"}
        )
        with urllib.request.urlopen(request, timeout=20) as response:
            return response.status, response.read(2) == b"PK" if url == DATA_URL else True
    except OSError as err:
        return str(err), False


def doctor():
    checks = {"python 3.12": sys.version_info[:2] == (3, 12)}
    for tool in ("git", "gh", "uv", "node", "npm", "ffmpeg", "docker"):
        path = shutil.which(tool)
        if tool == "docker":
            print(f"Optional container engine: {path or 'unavailable'}")
            continue
        if not path:
            checks[tool] = False
            continue
        args = ["-version" if tool == "ffmpeg" else "--version"]
        r = executable(tool, *args)
        line = (r.stdout or r.stderr).split("\n")[0]
        print(tool, line)
        checks[tool] = r.returncode == 0 and (tool != "node" or line.startswith("v22."))
        if tool == "gh":
            checks["gh authentication"] = executable("gh", "auth", "status").returncode == 0
    urls = [
        "https://pypi.org/simple/uv/",
        "https://registry.npmjs.org/npm/latest",
        "https://github.com/",
        DATA_URL,
    ]
    with ThreadPoolExecutor(4) as pool:
        for url, (status, ok) in zip(urls, pool.map(probe, urls), strict=True):
            checks[f"{url} ({status})"] = ok
    for name, ok in checks.items():
        print("PASS" if ok else "FAIL", name)
    return all(checks.values())


def verify_project(milestone, private=False):
    required = [
        "uv.lock",
        "LICENSE",
        "README.md",
        "CITATION.cff",
        ".github/workflows/ci.yml",
        *(f"brand/hindcast-{name}.svg" for name in ["mark", "mark-small", "icon"]),
    ]
    checks = {
        "scaffold": all(Path(f).is_file() for f in required),
        "Python 3.12": sys.version_info[:2] == (3, 12),
        "lint": executable("ruff", "check", ".").returncode == 0,
    }
    if milestone >= 1:
        check = subprocess.run([sys.executable, "-m", "pytest", "-q"])
        checks["tests"] = check.returncode == 0
    if milestone > 1:
        checks["milestone implemented"] = False
    for name, ok in checks.items():
        print("PASS" if ok else "FAIL", name)
    return all(checks.values())
