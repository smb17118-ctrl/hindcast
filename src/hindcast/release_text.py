"""Check reader-facing claims, references and the release boundary."""

import re
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

from .files import load

# Compare claims within clauses. A denial in another sentence cannot excuse a claim.
MONEY = re.compile(
    r"\b(?:guarantee(?:s|d|ing)?|promis(?:e[ds]?|ing)|risk[- ]?free|safe(?:st)?|"
    r"assured (?:returns?|income|gains?)|expected (?:returns?|gains?)|"
    r"(?:you (?:should|must|need to|ought to)|we (?:advise|recommend))"
    r"(?:\s+(?:you|always|now|to)){0,2}\s+"
    r"(?:invest|withdraw|buy|sell|save|spend|hold|allocate|time|retire|choose)\w*|"
    r"(?:you(?:'ll| will)|your money will)\s+(?:earn|make|gain|grow|last|double)|"
    r"recommended (?:withdrawal|allocation|fund|asset mix|product|stock)|"
    r"(?:cannot|can't|will never) lose|certain to (?:return|grow|profit|win))\b",
    re.I,
)
NEGATION = re.compile(
    r"\b(?:no|not|never|cannot|without|exclude[sd]?|precludes?|denies|nothing|"
    r"\w+n['’]t)(?:\s+(?!but\b|yet\b|however\b)[\w'’-]+){0,5}\s*$",
    re.I,
)
TITLES = re.compile(r'["“]safe withdrawal rates?["”]', re.I)
BANNED = (
    "grand " + "prize",
    "most promising " + "venture",
    "best " + "logo",
    "best " + "presentation",
    "competition " + "strategy",
    "dev" + "post",
    "hack" + "athon",
    "other " + "entries",
    "hindcast_" + "master_prompt",
    "hindcast_" + "review_ko",
    "owner_" + "briefing",
    "submission_" + "checklist",
    "revised_" + "spec",
)
SECRETS = re.compile(
    rb"(?:gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{40,}|"
    rb"-----BEGIN (?:OPENSSH |RSA |EC )?PRIVATE KEY-----|"
    rb"(?i:[a-z]:[/\\]users[/\\][^/\\\s]+[/\\]))"
)
LIMITS = {
    "domestic assets": r"domestic stocks",
    "no global mix": r"(?:no|without) (?:global|international)",
    "survivor selection": r"rich today|survivor|wealthy today",
    "missing events": r"catastroph|wars|closures",
    "annual only": r"\bannual\b",
    "tax omission": r"no taxes|no [^.]{0,80}\btax(?:es)?\b|without taxes|omit taxes",
    "fixed fee": r"one fee|one fixed|0\.2%|changing fee",
    "fixed behavior": r"fixed (?:money |spending )?(?:plans?|rules?)|flexible plan|rules stay fixed",
    "few long periods": r"groups of (?:starting|start|origin)|overlapping origin groups|longest horizon",
    "changing calibration": r"(?:calibration|success|odds)[^.]{0,45}(?:varies|changes|unstable|shift|varied|differs)",
    "overlap": r"overlap",
    "missed coverage": r"undercover|covered less|missed (?:their )?(?:nominal|the target)",
    "procedural blindness": r"procedur|blindness has limits",
    "AI disclosure": r"ai assist|ai-assist",
    "end date": r"2020|study\.origin",
    "license": r"non-commercial",
    "overconfidence": r"overspend",
    "discouragement": r"discourag",
    "misuse": r"seller|sales pitch|salesperson",
    "mitigation": r"receipt",
}


def read(path):
    return Path(path).read_text(encoding="utf-8")


def language_problems(text):
    """Yield a location and match. Explicitly quoted research terminology is allowed."""
    for num, original in enumerate(text.splitlines(), 1):
        line = TITLES.sub("", original)
        # Inline package identifiers in license tables are names, not assertions.
        line = re.sub(r"\x60(?:[@\w./]+-)+[\w.-]+\x60(?=\|\d+\.)", "", line)
        line = re.sub(r'https?://[^\s)"]+', "", line)
        line = re.sub(r"Promise<[\w\[\]]+>|(?:new |await )?Promise\.|new Promise\(", "", line)
        for hit in MONEY.finditer(line):
            prefix = re.split(r"[.!?;:]|\b(?:but|yet|however)\b", line[: hit.start()], flags=re.I)[
                -1
            ]
            # A list of nouns can share a single initial negation.
            if not re.search(r",\s+(?:we|you|the|it|returns?|these|your|this)\b", prefix, re.I):
                prefix = prefix.replace(",", "")
            if NEGATION.search(prefix):
                continue
            yield f"{num} {hit.group()}"


def omissions(text):
    plain = " ".join(re.sub(r"<[^>]+>", " ", text).split())
    return [label for label, pattern in LIMITS.items() if not re.search(pattern, plain, re.I)]


def tracked():
    raw = subprocess.check_output(["git", "ls-files", "-z"])
    return sorted(f.decode() for f in raw.split(b"\0") if f)


def reader_copy(path):
    p = Path(path)
    return (
        path.endswith((".md", ".md.j2", ".typ", ".typ.j2", ".svg", ".html", ".cff"))
        or path.startswith("web/src/")
        and p.suffix in {".tsx", ".ts"}
        or path
        in {"templates/language.json", "web/checks/graphics.mjs", "templates/references.json"}
    )


def claims(files):
    problems = []
    for filename in files:
        if reader_copy(filename):
            problems.extend(f"{filename} line {msg}" for msg in language_problems(read(filename)))
    for path in ["README.md", "paper/hindcast.typ", "web/src/Pages.tsx"]:
        body = read(path)
        problems.extend(f"{path} needs {item}" for item in omissions(body))
        for notice in ("AI assistance", "OpenAI Codex"):
            if notice not in body:
                problems.append(f"{path} needs {notice}")
    for path in [
        "web/src/common.tsx",
        "README.md",
        "docs/METHOD.md",
        "docs/VENTURE.md",
        "paper/hindcast.typ",
    ]:
        body = read(path)
        if not re.search("Educational (tool|use)", body) or not re.search("(No|Not) advice", body):
            problems.append(f"{path} lacks the notice")
    for filename in ["results/claims.json", "web/src/generated/study.json"]:
        problems.extend(f"{filename} line {msg}" for msg in language_problems(read(filename)))
    return problems


def boundary(files):
    problems = []
    for filename in files:
        path = Path(filename)
        lower = filename.casefold()
        if (
            lower.startswith((".agent/", "presentation/", ".env", "node_modules/", ".cache/"))
            or lower.endswith((".mp4", ".mov", ".srt", ".wav", ".pem", ".pfx", ".key", ".env"))
            or any(term in lower for term in BANNED)
        ):
            problems.append(filename)
            continue
        data = path.read_bytes()
        if SECRETS.search(data):
            problems.append(f"{filename} contains a possible credential or absolute home path")
        if b"\x00" not in data[:4096]:
            text = data.decode("utf-8", errors="replace").casefold()
            if any(term in text for term in BANNED):
                problems.append(f"{filename} contains non-project material")
    return problems


def references():
    """Check the citation inventory, checked uses, article keys and external research links."""
    sources = load("templates/references.json")
    checked = read("paper/references_checked.md")
    paper = read("paper/hindcast.typ")
    keys, urls = set(), set()
    problems = []
    for key, author, year, title, venue, url, use in sources:
        if key in keys or not all([author, year, title, venue, url, use]):
            problems.append(key)
        keys.add(key)
        urls.add(url)
        section = checked.split("### " + key + "\n")[-1].split("### ", 1)[0]
        if (
            not all(value in section for value in (author, year, title, venue, url, use))
            or urlsplit(url).scheme != "https"
            or not urlsplit(url).hostname
        ):
            problems.append("Check source " + key)
    called = set(re.findall(r'#ref\("([^"]+)"\)', paper))
    if not called or called - keys:
        problems.append("Unregistered article keys " + str(sorted(called - keys)))
    if set(re.findall(r"^### (\w+)$", checked, re.M)) != keys:
        problems.append("Reference index")
    if load("results/claims.json")["pre"]["source"]["consulted"] not in checked:
        problems.append("Access date")
    for path in [
        "docs/VENTURE.md",
        "docs/METHOD.md",
        "paper/hindcast.typ",
        "web/src/Pages.tsx",
        "data/LICENSE-DATA.md",
        "PREREGISTRATION.md",
    ]:
        for address in re.findall(r'https?://[^\s"<>]+', read(path)):
            if urlsplit(address).hostname in {
                "github.com",
                "smb17118-ctrl.github.io",
                "creativecommons.org",
            }:
                continue
            if not any(
                address.startswith(u) and address[len(u) :].strip(").,;") == "" for u in urls
            ):
                problems.append(f"{path} unregistered reference {address}")
    return problems


def audit():
    files = tracked()
    return {"H1": claims(files), "H2": boundary(files), "H3": references()}
