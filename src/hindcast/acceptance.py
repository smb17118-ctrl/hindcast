"""Assemble release evidence without changing any research artifact."""

import re
import shutil
import subprocess as sp
from pathlib import Path

from .files import load, sha
from .guard import RESULT, git
from .provenance import (
    RELEASE,
    archived_run,
    hosted_run,
    remote_refs,
    replay_ok,
    require,
    timeline,
)
from .readme import ROUTES, links, setup_check
from .register import CLAIMS, template
from .release_text import read

OUTPUT = Path("docs/ACCEPTANCE_REPORT.md")
CODES = tuple(
    f"{group}{n}"
    for group, count in [("R", 7), ("P", 6), ("Q", 4), ("H", 3)]
    for n in range(1, count + 1)
)
LIMITS = {"performance": 90, "accessibility": 95, "best-practices": 95}
CHECKS = Path("docs/checks")
BROWSER = Path("web/test-results")
TIMINGS = {
    "clean": "quickstart",
    "quick": "quick",
    "overlap": "quick-concurrent",
    "windows": "full-default",
    "additional": "full",
    "hosted": "ci-full",
}


def measured_seconds(name):
    log = read(CHECKS / f"{name}.txt")
    match = re.search(r"PASS (?:quick|full) reproduction \| (\d+\.\d+) s$", log, re.M)
    return match[1] if match else "Unavailable"


def document(claims, statuses):
    require(set(statuses) == set(CODES), "Incomplete verification record")
    require(set(statuses.values()) <= {"PASS", "FAIL"}, "Invalid verification status")
    record = load(RELEASE)
    first = git("log", "--reverse", "--format=%H", "--", RESULT).splitlines()[0]
    return template(
        "ACCEPTANCE_REPORT.md.j2",
        c=claims,
        state=statuses,
        total=len(CODES),
        passed=sum(word == "PASS" for word in statuses.values()),
        record=record,
        jobs=record["jobs"],
        first=first,
        scores=load(CHECKS / "browser.json")["lighthouse"]["scores"],
        times={key: measured_seconds(name) for key, name in TIMINGS.items()},
    ).encode()


def current_document(claims):
    """The rendering can be checked offline. Only assess() sets the statuses."""
    if not OUTPUT.is_file():
        return not git("ls-files", "--", OUTPUT)
    rows = re.findall(r"^\| ([RPQH]\d+) \| (PASS|FAIL) \|", read(OUTPUT), re.M)
    return tuple(code for code, _ in rows) == CODES and OUTPUT.read_bytes() == document(
        claims, dict(rows)
    )


def browser_record():
    record = load(BROWSER / "quality.json")
    saved = load(CHECKS / "browser.json")
    fingerprint = load(CLAIMS)["hash"]
    require(record["index"] == sha("web/dist/index.html"), "Wrong production build")
    require(record["index"] == saved["index"], "Refresh the evidence for this build")
    require(record["hash"] == saved["hash"] == fingerprint, "Site version mismatch")
    require(all(saved["records"].values()), "Incomplete browser snapshot")
    require(set(saved["records"]) == set(record["records"]), "Changed test inventory")
    return record


def axe_results(audit):
    expected = {(theme, path) for theme in ("light", "dark") for path in ROUTES if path}
    require(
        {(r["theme"], r["route"]) for r in audit} == expected and len(audit) == len(expected),
        "Incomplete route or theme coverage",
    )
    return all(
        r["rules"] > 0 and not any(v["impact"] in {"serious", "critical"} for v in r["violations"])
        for r in audit
    )


def performance(report):
    return (
        report["formFactor"] == "mobile"
        and report["required"] == LIMITS
        and all(report["scores"][key] >= bound for key, bound in LIMITS.items())
    )


def stored_web():
    saved = load(CHECKS / "browser.json")
    require(axe_results(saved["axe"]), "Archived accessibility")
    require(performance(saved["lighthouse"]), "Archived Lighthouse")
    require(
        saved["contrast"]["text_min"] >= 4.5 and saved["contrast"]["graphic_min"] >= 3, "Contrast"
    )
    require(saved["e2e"]["hash"] == saved["hash"] and saved["e2e"]["checks"], "Saved browser data")
    for name in ("hindcast-mark", "hindcast-mark-small", "hindcast-icon", "lockup"):
        require(sha(f"web/public/{name}.svg") == sha(f"brand/{name}.svg"), name)
    return True


def stored_replays():
    for name in TIMINGS.values():
        require(replay_ok(read(CHECKS / f"{name}.txt"), quick=name.startswith("quick")), name)
    return True


def licenses():
    return all(
        text in read(path)
        for path, text in (
            ("LICENSE", "MIT License"),
            ("data/LICENSE-DATA.md", "CC BY-NC-SA 4.0"),
            ("THIRD_PARTY_NOTICES.md", "Jordà"),
            ("CITATION.cff", "repository-code:"),
            ("web/public/third-party.txt", "react-dom "),
            ("web/public/third-party.txt", "@fontsource-variable/fraunces "),
            ("web/public/third-party.txt", "@fontsource-variable/inter "),
            ("web/public/third-party.txt", "@fontsource-variable/jetbrains-mono "),
            ("README.md", "CC BY 4.0"),
        )
    )


def run_program(cmd, *, where=".", timeout=None):
    return (
        sp.run([shutil.which(cmd[0]) or cmd[0], *cmd[1:]], cwd=where, timeout=timeout).returncode
        == 0
    )


def assess(checks):
    """Attempt independent checks after a failure. Never reuse an old live status."""
    results = {}

    def measure(label, action):
        print("Checking", label, flush=True)
        try:
            value = action()
            if not value:
                raise ValueError("Check returned no evidence")
        except (OSError, ValueError, KeyError, IndexError, sp.SubprocessError) as err:
            print("FAIL", label, str(err), flush=True)
            results[label] = False
            return None
        results[label] = True
        return value

    local = measure("Git timeline", timeline)
    remote = measure("Remote tag and branch", remote_refs)
    hosted = measure("Current hosted jobs", lambda: remote and hosted_run(remote))
    pinned = measure("Archived jobs", archived_run)
    history = measure("Saved full and quick comparisons", stored_replays)
    startup = measure("Startup record", setup_check)
    targets = measure("Documentation and links", links)
    license_ok = measure("License inventory", licenses)
    browser = measure("Browser audit", browser_record)
    stored = measure("Archived measurements and identity", stored_web)
    a11y = measure("Accessibility coverage", lambda: axe_results(load(BROWSER / "axe.json")))
    measures = measure(
        "Mobile scores and reports",
        lambda: (
            performance(load(BROWSER / "lighthouse/summary.json"))
            and all(
                (BROWSER / f"lighthouse/report.{ext}").stat().st_size > 0
                for ext in ("html", "json")
            )
        ),
    )
    live = measure(
        "Published routes",
        lambda: run_program(["node", "checks/smoke.mjs", "--live"], where="web", timeout=360),
    )
    fresh = measure(
        "Current replay", lambda: run_program(["uv", "run", "hindcast", "reproduce", "--quick"])
    )

    def ok(*names):
        return all(checks.get(name) for name in names)

    def page(*names):
        return (
            browser
            and ok("Production build", "Site assets")
            and all(browser["records"].get(name) for name in names)
        )

    rows = {
        "R1": ok("R1 design study"),
        "R2": local and remote and ok("Frozen protocol and hashes"),
        "R3": local and ok("R3 first-run record", "Independent dry run"),
        "R4": fresh and history and pinned and hosted,
        "R5": ok("tests", "Web tests", "P5 cross-language parity", "lint", "Python 3.12"),
        "R6": ok("R6 report freshness", "Print reproduction", "Methods and identity"),
        "R7": ok("R7 diagnostics and sensitivity runs", "R6 report freshness"),
        "P1": live and page("smoke") and ok("Served PDF matches paper"),
        "P2": page("e2e"),
        "P3": a11y and stored and page("axe", "contrast"),
        "P4": measures and stored and page("lighthouse"),
        "P5": ok("P5 cross-language parity", "R6 report freshness"),
        "P6": live and page("smoke", "e2e"),
        "Q1": startup and targets,
        "Q2": hosted and pinned,
        "Q3": license_ok and stored and ok("scaffold", "Q3 dependency notices"),
        "Q4": pinned and hosted,
        "H1": live and ok("H1 publication audit"),
        "H2": ok("H2 publication audit"),
        "H3": ok("H3 publication audit"),
    }
    verdicts = {code: "PASS" if evidence else "FAIL" for code, evidence in rows.items()}
    OUTPUT.write_bytes(document(load(CLAIMS), verdicts))
    results.update({code: bool(evidence) for code, evidence in rows.items()})
    return results
