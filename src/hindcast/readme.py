"""Audit the documented startup path and links without executing Markdown."""

import posixpath
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import unquote, urldefrag, urlsplit

from .guard import REMOTE, git
from .provenance import BASE, replay_ok, request, require
from .release_text import read, tracked

SITE = "https://smb17118-ctrl.github.io/hindcast/"
ROUTES = {"", "/", "/evidence", "/limits", "/about", "/method"}
SECTION_ORDER = (
    'src="brand/lockup.svg"',
    "Money forecasts that show their track record.",
    "[![Verify]",
    "For reviewers",
    "## Does ",
    "(docs/calculator.png)",
    "## Quickstart",
    "## What it is for",
    "## Data and samples",
    "## Method",
    "## Evaluation",
    "**Backtest disclosure**",
    "## Limitations and risks",
    "## How the analysis was blinded",
    "|Review question|Evidence|",
    "## Repository map",
    "## Attribution, licenses and citation",
    "### How to cite",
    "**AI assistance.",
)
ALLOWED = {
    "img.shields.io": "/badge/",
    "github.com": urlsplit(BASE).path + "/",
    urlsplit(SITE).hostname: "/hindcast/",
    "docs.astral.sh": "/uv/",
    "www.macrohistory.net": "/database/",
}
RESEARCH = [
    f"git clone {REMOTE} && cd hindcast",
    "uv sync",
    "uv run hindcast demo",
    "uv run hindcast reproduce --quick",
]
OPTIONAL = ["cd web && npm ci && npm run dev"]
SNIPPET = re.compile(r"^```sh\n(.*?)\n```$", re.M | re.S)
LINK = re.compile(r'\]\(([^)\s]+)\)|\b(?:src|href)="([^"]+)"')


def quickstart(markdown):
    section = markdown.split("## Quickstart\n", 1)[1].split("\n## ", 1)[0]
    return [s.splitlines() for s in SNIPPET.findall(section)]


def setup_check():
    doc = read("README.md")
    positions = [doc.index(item) for item in SECTION_ORDER]
    require(positions == sorted(positions), "README order")
    require(quickstart(doc) == [RESEARCH, OPTIONAL], "Startup commands changed")
    log = read("docs/checks/quickstart.txt")
    require(re.findall(r"^\$ (.+)$", log, re.M) == RESEARCH + OPTIONAL, "Quickstart log")
    require(replay_ok(log, quick=True), "Missing quick replay")
    require(
        log.count("PASS exit 0 in ") == 3 and "synthetic outcomes only" in log,
        "Check installation, demo and replay exit status",
    )
    for line in (
        "PASS npm ci",
        "PASS development server, calculator, spending, saving and paper",
        "PASS no tracked changes or unignored files",
        "PASS clean checkout in",
    ):
        require(line in log, line)
    commit = re.search(r"^PASS clone ([0-9a-f]{40})$", log, re.M)
    require(commit and git("merge-base", commit[1], "HEAD") == commit[1], "Checkout ancestry")
    require(
        quickstart(git("show", commit[1] + ":README.md")) == quickstart(doc),
        "Recheck the new startup commands in a fresh checkout",
    )
    require(
        not git(
            "diff",
            "--name-only",
            commit[1],
            "--",
            "uv.lock",
            "pyproject.toml",
            "web/package-lock.json",
            "web/package.json",
            "tools/check_clone.py",
            "web/checks/quickstart.mjs",
            "src/hindcast/reproduce.py",
        ),
        "Recheck the new environment",
    )
    return commit[1]


def anchors(doc):
    return {
        re.sub(r"[^\w -]", "", title.lower()).replace(" ", "-")
        for title in re.findall(r"^#{1,6} (.+)$", doc, re.M)
    } | set(re.findall(r'<a (?:id|name)="([^"]+)"', doc))


def check_link(path, link, files):
    dest, anchor = urldefrag(link)
    if urlsplit(dest).scheme:
        require(dest.startswith("https://") and urlsplit(dest).hostname, link)
        if dest.startswith(SITE):
            require(anchor in ROUTES, link)
        return dest
    require(not dest.startswith("/") and "\\" not in dest and "?" not in dest, link)
    src = posixpath.dirname(path)
    target = posixpath.normpath(posixpath.join(src, unquote(dest))) if dest else path
    directory = any(name.startswith(target + "/") for name in files)
    require(target in files or directory, f"{path} has a missing target {link}")
    if anchor:
        target += "/README.md" if directory else ""
        require(target in files and unquote(anchor) in anchors(read(target)), f"{path} {link}")
    return None


def documentation():
    files = set(tracked())
    addresses = set()
    count = 0
    for path in sorted(files):
        if not path.endswith(".md"):
            continue
        for markdown, html in LINK.findall(read(path)):
            remote = check_link(path, markdown or html, files)
            if remote and path == "README.md":
                addresses.add(remote)
            if not remote:
                count += 1
    require(SITE in addresses and BASE + "/tree/prereg-v1" in addresses, "Missing public links")
    return count, sorted(addresses)


def reachable(url):
    parts = urlsplit(url)
    require(parts.netloc in ALLOWED and parts.path.startswith(ALLOWED[parts.netloc]), url)
    for attempt in range(2):
        try:
            with urllib.request.urlopen(request(url), timeout=25) as response:
                require(response.status == 200 and response.read(32), url)
                return url
        except OSError:
            if attempt:
                raise
            time.sleep(1)


def links():
    count, addresses = documentation()
    with ThreadPoolExecutor(4) as pool:
        visited = list(pool.map(reachable, addresses))
    print("Documentation", count, "local links and", len(visited), "external README targets")
    return count, visited
