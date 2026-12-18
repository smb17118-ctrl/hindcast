"""Immutable experiment → claims ledger → public copy and machine-readable views."""

import hashlib
import subprocess
import sys
from pathlib import Path

from .figures import figures
from .files import encode, load
from .guard import RESULT, replay_check
from .publication import freshness
from .register import CLAIMS, LANGUAGE, registration_ok, template

REPO = "https://github.com/smb17118-ctrl/hindcast"
LIVE = "https://smb17118-ctrl.github.io/hindcast/"
NAMES = {
    "TMC": "domestic Monte Carlo",
    "USMC": "US-history Monte Carlo",
    "WB": "world bootstrap",
    "CLIM": "base rates",
    "HINDCAST": "Hindcast",
    "GBM": "gradient boosting",
    "POOL": "pooled Monte Carlo",
    "TILT": "ungated tilt",
    "RECAL": "recalibration",
    "HMM": "regime model",
}


def ledger():
    run = replay_check()
    if not registration_ok():
        raise ValueError("Registration drift")
    pre = load(CLAIMS)["pre"]
    claims = {"pre": pre, "run": run, "site": LIVE, "repo": REPO, "names": NAMES}
    for name in run["outputs"]:
        claims[Path(name).stem] = load(RESULT / name)
    language = load(LANGUAGE)
    claims["language"] = language
    grid = claims["comparisons"]
    for row in grid.values():
        row["sentence"] = language[row["verdict"]].format(
            first=NAMES[row["first"]], second=NAMES[row["second"]]
        )
    claims["counts"] = {
        v: sum(r["verdict"] == v for r in grid.values())
        for v in ["Supported", "Contradicted", "Inconclusive", "Not testable"]
    }
    claims["high"] = next(
        row
        for row in claims["detail"]["bands"]
        if row["method"] == "TMC" and row["h"] == 30 and row["band"] == 9
    )
    claims["latest"] = {
        r["kind"]: r for r in claims["detail"]["coefficients"] if r["year"] == pre["audit"]["last"]
    }
    claims["focal"] = grid["C1-20"]
    sensitivity = [r["effects"]["C1-20"] for r in claims["robustness"].values() if "effects" in r]
    claims["sensitivity"] = {
        "n": len(sensitivity),
        "min": min(sensitivity),
        "max": max(sensitivity),
    }
    claims["hash"] = hashlib.sha256(encode(claims, compact=True)).hexdigest()
    return claims


def high_chart(c):
    """Vector figure with direct labels and a companion data table in the report."""
    band = c["high"]
    parts = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 528" role="img" aria-labelledby="title desc">',
        '<title id="title">The same high forecasts met different histories</title>',
        '<desc id="desc">Opening years run from oldest to newest. Circles show the weighted observed frequency. Diamonds show the mean quoted probability.</desc>',
        '<rect width="1080" height="528" fill="#F7F5F0" rx="12"/>',
        '<g fill="#0E1B2A" font-family="Inter,Arial,sans-serif" font-size="20">',
        '<text x="42" y="54" font-family="Fraunces,Georgia,serif" font-weight="600" font-size="36">A high forecast meant different things across eras.</text>',
        f'<text x="42" y="91" fill="#4A5868">Domestic Monte Carlo · {band["h"]} years · quoted 90% or higher · both plan types</text>',
    ]
    for x, title in [
        (42, "Origin years"),
        (207, "Questions"),
        (351, "Observed frequency"),
        (890, "Mean quote"),
    ]:
        parts.append(f'<text x="{x}" y="149" font-size="17" font-weight="600">{title}</text>')
    for j, row in enumerate(reversed(band["periods"])):
        y = 199 + j * 65
        observed = row["observed"]
        p = row["forecast"]
        a = 350 + 504 * observed
        b = 350 + 504 * p
        parts.extend(
            [
                f'<text x="42" y="{y + 7}">{row["first"]}–{row["last"]}</text>',
                f'<text x="208" y="{y + 7}">{row["n"]:,}</text>',
                f'<path stroke="#B4BDC6" stroke-width="2" d="M350 {y}h504"/>',
                f'<path stroke="#1D4ED8" stroke-width="7" d="M350 {y}H{a:.2f}"/>',
                f'<circle cx="{a:.2f}" cy="{y}" r="8" fill="#1D4ED8"/>',
                f'<rect x="{a - 92:.2f}" y="{y - 15}" width="78" height="30" rx="4" fill="#F7F5F0"/>',
                f'<text x="{a - 21:.2f}" y="{y + 7}" text-anchor="end" fill="#1D4ED8" font-family="JetBrains Mono,monospace">{observed:.1%}</text>',
                f'<path fill="#0E1B2A" d="M{b:.2f} {y - 9}l9 9 -9 9 -9 -9z"/>',
                f'<text x="890" y="{y + 7}" font-family="JetBrains Mono,monospace">{p:.1%}</text>',
            ]
        )
    parts += [
        '<text x="42" y="463" fill="#4A5868" font-size="17">Each horizontal scale runs from 0 to 100%. Circles show outcomes. Diamonds show forecasts.</text>',
        f'<text x="42" y="496" fill="#4A5868" font-size="16">Overlapping histories · JST R6 · CC BY-NC-SA 4.0 · educational use · results {c["hash"][:12]}</text>',
        "</g></svg>",
    ]
    return ("\n".join(parts) + "\n").encode()


def public_files(c):
    yield CLAIMS, encode(c, compact=True)
    yield Path("paper/figures/track-record.svg"), high_chart(c)
    yield from figures(c)
    yield (
        Path("registry/2020-origin.json"),
        encode({"hash": c["hash"], "license": "CC BY-NC-SA 4.0", "forecasts": c["forward"]}),
    )
    for source, path in [
        ("README.md.j2", "README.md"),
        ("registry.md.j2", "registry/README.md"),
        ("METHOD.md.j2", "docs/METHOD.md"),
        ("VENTURE.md.j2", "docs/VENTURE.md"),
        ("paper.typ.j2", "paper/hindcast.typ"),
    ]:
        if not (Path("templates") / source).is_file():
            continue
        yield (
            Path(path),
            template(
                source,
                c=c,
                a=c["pre"]["audit"],
                d=c["pre"]["design"],
                high=c["high"],
                grid=c["comparisons"],
                detail=c["detail"],
                refs=load("templates/references.json"),
            ).encode(),
        )
    refs = load("templates/references.json")
    body = [
        "# Sources checked",
        "",
        f"Consulted {c['pre']['source']['consulted']} UTC. Each entry records the supported use. Publication dates refer to the cited work.",
        "",
    ]
    for key, authors, date, title, venue, url, use in refs:
        body.extend(
            [f"### {key}", f"{authors} ({date}). [{title}]({url}). *{venue}*.", "", use, ""]
        )
    body.append(f"<!-- results {c['hash']} -->\n")
    yield Path("paper/references_checked.md"), "\n".join(body).encode()


def render(check=False, private=False):
    c = ledger()
    items = list(public_files(c))
    if Path("src/hindcast/site.py").is_file():
        from .site import assets

        items.extend(assets(c))
    changed = []
    for path, data in items:
        if not path.exists() or path.read_bytes() != data:
            changed.append(str(path))
            if not check:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
    if check:
        from .acceptance import OUTPUT, current_document

        changed.extend(freshness(c))
        if not current_document(c):
            changed.append(str(OUTPUT))
    if private:
        extension = Path(".agent/kit.py")
        if not extension.is_file():
            raise FileNotFoundError("No local publishing extension")
        subprocess.run(
            [sys.executable, str(extension), *(["--check"] if check else [])], check=True
        )
    print(f"Claims {c['hash']} · {len(items)} generated sources and data files")
    if changed:
        print("STALE" if check else "Rendered", *changed)
    return not (check and changed)
