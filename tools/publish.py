"""Build the journal article with the same offline type as the website.

Run npm ci in web first. No host fonts or network requests take part in layout.
"""

import argparse
import hashlib
import json
import re
from datetime import datetime
from importlib.metadata import version
from pathlib import Path

import pymupdf
import typst
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

PDF = Path("paper/hindcast.pdf")
TYP = PDF.with_suffix(".typ")
RECORD = PDF.with_name("build.json")
LEDGER = Path("results/claims.json")
VENTURE = Path("docs/VENTURE.md")
BRIEF = VENTURE.with_suffix(".pdf")
FONTS = Path(".cache/press-fonts")
WOFF = Path("web/node_modules/@fontsource-variable")
FACES = {
    "fraunces": ("Fraunces", (600,)),
    "inter": ("Inter", (400, 600, 700)),
    "jetbrains-mono": ("JetBrains Mono", (400, 600)),
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def font_source(name):
    return WOFF / name / "files" / f"{name}-latin-wght-normal.woff2"


def build_fonts():
    FONTS.mkdir(parents=True, exist_ok=True)
    for name, (family, weights) in FACES.items():
        font = TTFont(font_source(name), recalcTimestamp=False)
        for weight in weights:
            face = instantiateVariableFont(font, {"wght": weight}, inplace=False)
            face.flavor = None
            face.recalcTimestamp = False
            style = {400: "Regular", 600: "SemiBold", 700: "Bold"}[weight]
            full = f"{family} {style}"
            postscript = family.replace(" ", "") + "-" + style
            names = {1: family, 2: style, 4: full, 6: postscript, 16: family, 17: style}
            for key, value in names.items():
                face["name"].removeNames(nameID=key)
                face["name"].setName(value, key, 3, 1, 0x409)
            face.save(FONTS / (postscript + ".ttf"))


def venture_source(ledger):
    """The two print pages share their exact text and links with the Markdown."""
    style = TYP.read_text(encoding="utf-8").split("#eyebrow[PLANNING PROBABILITIES")[0]
    style = style.replace("../brand/", "brand/").replace("RESEARCH NOTE", "VENTURE BRIEF")
    style = re.sub(
        r"#set document\(.*?\)\n",
        '#set document(title: "Hindcast — Venture brief", author: "smb17118-ctrl", date: none)\n',
        style,
    )
    out = [style, "#set text(size: 11.5pt)", "#set par(leading: 6.6pt, spacing: 12pt)"]

    def link(match):
        label, url = match.groups()
        if url.startswith("../"):
            url = ledger["repo"] + "/blob/main/" + url[3:]
        if url.endswith("/registry/"):
            url = url.replace("/blob/main/", "/tree/main/")
        return f'#out("{url}")[{label}]'

    for part in VENTURE.read_text(encoding="utf-8").strip().split("\n\n"):
        if part.startswith("# ") or part.startswith("<!-- results "):
            continue
        if part == "<!-- pagebreak -->":
            out.append("#pagebreak()")
        elif part.startswith("## "):
            section, title = part[3:].split(" · ", 1)
            out.extend([f"#eyebrow[HINDCAST  /  {section}]", f"#title[{title}]"])
        elif part.startswith("### "):
            out.append(f"#sub[{part[4:]}]")
        else:
            part = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", link, part).replace("**", "*")
            if part.startswith(("All external", "Sources checked")):
                part = "#v(1fr)\n#small[" + part + "]"
            elif part.startswith("> "):
                part = "#strip[" + part[2:] + "]"
            out.append(part)
    return "\n\n".join(out).encode()


def make():
    ledger = json.loads(LEDGER.read_bytes())
    build_fonts()
    stamp = datetime.fromisoformat(ledger["run"]["finished"])
    options = dict(
        root=Path.cwd(),
        font_paths=[str(FONTS)],
        ignore_system_fonts=True,
        timestamp=int(stamp.timestamp()),
    )
    result = typst.compile(TYP, **options)
    brief = typst.compile(venture_source(ledger), **options)
    product = pymupdf.open(stream=brief, filetype="pdf")
    print("Product note", len(product), "pages", [len(p.get_text().split()) for p in product])
    doc = pymupdf.open(stream=result, filetype="pdf")
    print("Article", len(doc), "pages")
    summary = []
    for page in doc:
        blocks = page.get_text("blocks")
        text = page.get_text()
        print(page.number + 1, len(text.split()), "words", " ".join(text.split()[:13]))
        if any(
            a < -0.1 or b < -0.1 or x > page.rect.width + 0.1 or y > page.rect.height + 0.1
            for a, b, x, y, *_ in blocks
        ):
            raise ValueError(f"Page {page.number + 1} contains content outside the page")
        summary.append(digest(text.encode()))
    inputs = [
        LEDGER,
        TYP,
        VENTURE,
        Path("brand/lockup.svg"),
        *sorted(Path("paper/figures").glob("*.svg")),
        *(font_source(k) for k in FACES),
    ]
    record = {
        "results": ledger["hash"],
        "typst": version("typst"),
        "timestamp": stamp.isoformat(),
        "pages": len(doc),
        "sha256": digest(result),
        "venture": {"pages": len(product), "sha256": digest(brief)},
        "inputs": {p.as_posix(): digest(p.read_bytes()) for p in inputs},
        "text_sha256": summary,
    }
    return result, doc, (json.dumps(record, indent=2) + "\n").encode(), brief, product


def validate(doc):
    if len(doc) != 9:
        raise ValueError("An article section overflowed. Check section starts above.")
    if [p for level, _, p in doc.get_toc() if level == 1] != list(range(1, 10)):
        raise ValueError("An article section is missing its bookmark")
    for page in doc:
        text = page.get_text()
        if "Educational" not in text or "advice" not in text:
            raise ValueError(f"Missing footer on page {page.number + 1}")
        if len(text.split()) < 85 or "\ufffd" in text:
            raise ValueError(f"Check copy or fonts on page {page.number + 1}")
    text = "\n".join(p.get_text() for p in doc)
    for label in (
        "Abstract",
        "C1",
        "C4",
        "Brier",
        "Robustness",
        "Limitations",
        "AI assistance",
        "References",
    ):
        if label not in text:
            raise ValueError(f"Missing {label}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--draft", action="store_true")
    args = parser.parse_args()
    result, doc, record, brief, product = make()
    if args.draft and not args.check:
        tmp = Path(".cache/pdf")
        tmp.mkdir(parents=True, exist_ok=True)
        (tmp / "draft.pdf").write_bytes(result)
        (tmp / "brief.pdf").write_bytes(brief)
    else:
        validate(doc)
        if len(product) != 2 or any(
            "Educational" not in p.get_text() or len(p.get_text().split()) < 170 for p in product
        ):
            raise ValueError("Check the product note layout")
        if args.check:
            if (
                result != PDF.read_bytes()
                or record != RECORD.read_bytes()
                or brief != BRIEF.read_bytes()
            ):
                raise SystemExit("Stale article, source or publication record")
            print("PASS article, text and all input hashes")
        else:
            PDF.write_bytes(result)
            BRIEF.write_bytes(brief)
            RECORD.write_bytes(record)
            print(PDF, digest(result))
