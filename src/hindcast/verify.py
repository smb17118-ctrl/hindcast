"""Release checks. Remote access is deliberate and restricted to preflight/release."""

import shutil
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter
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


def design_evidence():
    from .design import N_COVER, N_SEEDS, ROOT, aggregate
    from .files import encode, load
    from .worlds import WORLD_NAMES

    runs = [load(p) for p in sorted((ROOT / "seeds").glob("*.json"))]
    coverage = load(ROOT / "coverage.json")
    if {(r["world"], r["seed"]) for r in runs} != {
        (name, j) for name in WORLD_NAMES for j in range(N_SEEDS)
    }:
        return False
    if {(r["world"], r["seed"]) for r in coverage} != {
        (name, 1000 + j) for name in ("IID", "GLOBAL") for j in range(N_COVER)
    }:
        return False
    summary = aggregate(runs, coverage)
    return (
        len(runs) == N_SEEDS * 4
        and len(coverage) == N_COVER * 2
        and all(r["paths"] == 4000 for r in runs)
        and load(ROOT / "oracle.json")["paths"] == 200000
        and encode(summary) == (ROOT / "summary.json").read_bytes()
    )


def unit_results(path):
    """Parse the test runners' fresh local reports and reject silently skipped cases."""
    root = ET.parse(path).getroot()
    cases = root.findall(".//testcase")
    incomplete = [
        node
        for node in cases
        if any(child.tag in {"error", "failure", "skipped"} for child in node)
    ]
    if not cases or incomplete:
        print("Incomplete test run", path, len(cases), len(incomplete))
        return []
    return [node.attrib["name"] for node in cases]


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
        xml = ".cache/pytest.xml"
        check = subprocess.run([sys.executable, "-m", "pytest", "-q", f"--junitxml={xml}"])
        checks["tests"] = check.returncode == 0 and bool(unit_results(xml))
    if milestone >= 2:
        checks["R1 design study"] = design_evidence()
    if milestone >= 3:
        from .files import load
        from .pipeline import VARIANTS
        from .register import registration_ok

        checks["Frozen protocol and hashes"] = registration_ok()
        base = Path("results/blinded")
        checks["Independent dry run"] = (
            all(
                load(base / f"{name}.json")["warning"].startswith("SCRAMBLED OUTCOMES, NOT RESULTS")
                for name in ("comparisons", "detail", "hmm", "protocol", "robustness")
            )
            and load(base / "protocol.json")["data"]["dummy"] is True
            and set(load(base / "robustness.json")["data"]) == set(VARIANTS)
        )
    if milestone >= 4:
        from .guard import replay_check
        from .report import render

        checks["R3 first-run record"] = replay_check()["unblindings"] == 1
        checks["R6 report freshness"] = render(check=True)
    if milestone >= 5:
        checks["Site assets"] = all(
            Path(path).is_file()
            for path in (
                "web/package-lock.json",
                "web/src/main.tsx",
                "web/src/Calculator.tsx",
                "web/public/data/bands.json",
                "web/src/Evidence.tsx",
                "web/src/Pages.tsx",
                "web/public/data/returns.json",
            )
        )
        web_tests = subprocess.run(
            [
                shutil.which("npm") or "npm",
                "test",
                "--",
                "--reporter=default",
                "--reporter=junit",
                "--outputFile.junit=.cache/vitest.xml",
            ],
            cwd="web",
        )
        cases = unit_results("web/.cache/vitest.xml") if web_tests.returncode == 0 else []
        checks["Web tests"] = bool(cases)
        vectors = load("web/tests/parity.json")
        expected = [
            f"Python parity > replays {len(v['data'])} annual return pairs"
            for v in vectors["vectors"]
        ] + [f"Python parity > {v['sampler']} {v['kind']} {v['years']}" for v in vectors["probs"]]
        checks["P5 cross-language parity"] = bool(
            vectors["vectors"] and vectors["probs"]
        ) and Counter(expected) <= Counter(cases)
        checks["Production build"] = (
            subprocess.run([shutil.which("npm") or "npm", "run", "build"], cwd="web").returncode
            == 0
        )
    if milestone >= 6:
        checks["Q3 dependency notices"] = (
            subprocess.run([sys.executable, "tools/notices.py", "--check"]).returncode == 0
        )
        checks["Browser QA"] = (
            subprocess.run([shutil.which("npm") or "npm", "run", "quality"], cwd="web").returncode
            == 0
        )
    if milestone >= 7:
        from .publication import research_tables

        checks["R7 diagnostics and sensitivity runs"] = research_tables(load("results/claims.json"))
        checks["Print reproduction"] = (
            subprocess.run(
                [
                    shutil.which("uv") or "uv",
                    "run",
                    "--locked",
                    "--group",
                    "publish",
                    "python",
                    "tools/publish.py",
                    "--check",
                ]
            ).returncode
            == 0
        )
        checks["Methods and identity"] = all(
            Path(p).is_file()
            for p in (
                "docs/METHOD.md",
                "docs/VENTURE.md",
                "docs/VENTURE.pdf",
                "brand/README.md",
                "brand/brand-sheet.png",
                "paper/figures/visual-abstract.png",
                "paper/references_checked.md",
            )
        )
        checks["Served PDF matches paper"] = (
            Path("web/dist/hindcast.pdf").read_bytes() == Path("paper/hindcast.pdf").read_bytes()
        )
        if private:
            checks["Local editions"] = render(check=True, private=True)
    if milestone >= 8:
        from .release_text import audit

        for category, errors in audit().items():
            for message in errors:
                print(f"{category} {message}")
            checks[f"{category} publication audit"] = not errors
        if private:
            checks["Local package checks"] = (
                subprocess.run(
                    [sys.executable, ".agent/accept.py", "--milestone", str(milestone)]
                ).returncode
                == 0
            )
    if milestone == 9:
        from .acceptance import assess

        checks.update(assess(checks))
    for name, ok in checks.items():
        print("PASS" if ok else "FAIL", name)
    return all(checks.values())
