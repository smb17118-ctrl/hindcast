"""Release provenance of print and web figures independent of the toolchain."""

from pathlib import Path

from .files import load, sha

ARTICLE = Path("paper/hindcast.pdf")
VENTURE = Path("docs/VENTURE.pdf")
PAPER = Path("paper/build.json")
GRAPHICS = Path("docs/checks/graphics.json")
SIZES = {
    "brand/brand-sheet.png": (1800, 1200),
    "paper/figures/visual-abstract.png": (1800, 1200),
    "docs/calculator.png": (1440, 1020),
}


def same(path, digest):
    return Path(path).is_file() and sha(path) == digest


def changed_inputs(doc):
    return [
        path
        for path, digest in doc["inputs"].items()
        if not (path.startswith("web/node_modules/") and not Path(path).exists())
        and not same(path, digest)
    ]


def freshness(c):
    """No web packages needed to check the committed copies; full rebuild uses npm ci."""
    errors = []
    for path in (PAPER, GRAPHICS):
        if not path.is_file():
            errors.append(str(path))
            continue
        record = load(path)
        if record["results"] != c["hash"]:
            errors.append(f"{path}: results changed")
        errors.extend(f"{path}: input changed: {name}" for name in changed_inputs(record))
        if path == PAPER:
            expected = {
                "paper/hindcast.typ",
                "docs/VENTURE.md",
                "results/claims.json",
                "brand/lockup.svg",
            }
            expected.update(p.as_posix() for p in Path("paper/figures").glob("*.svg"))
            if (
                not expected.issubset(record["inputs"])
                or not same(ARTICLE, record["sha256"])
                or len(record["text_sha256"]) != record["pages"]
                or not 6 <= record["pages"] <= 9
            ):
                errors.append(str(ARTICLE))
            if not same(VENTURE, record["venture"]["sha256"]) or record["venture"]["pages"] != 2:
                errors.append(str(VENTURE))
        else:
            if not {
                "web/checks/graphics.mjs",
                "web/src/Calculator.tsx",
                "results/claims.json",
            }.issubset(record["inputs"]):
                errors.append("Missing figure inputs")
            for name, size in SIZES.items():
                item = record["outputs"].get(name, {})
                if not same(name, item.get("sha256")):
                    errors.append(name)
                    continue
                data = Path(name).read_bytes()
                if (
                    not data.startswith(b"\x89PNG\r\n\x1a\n")
                    or len(data) != item["bytes"]
                    or len(data) >= 5_000_000
                    or (item["width"], item["height"]) != size
                    or tuple(int.from_bytes(data[i : i + 4], "big") for i in (16, 20)) != size
                ):
                    errors.append(name)
    return errors


def research_tables(c):
    detail = c["detail"]
    methods = set(c["names"])
    tables = {"all", "10", "20", "30", "post", "US", "abroad"}
    bands = {(row["method"], row["h"], row["band"]) for row in detail["bands"]}
    return (
        set(detail["scores"]) == tables
        and all(set(x) == methods for x in detail["scores"].values())
        and set(detail["plans"]) == {"spend-20", "spend-30", "save-10", "save-20", "save-30"}
        and len(bands) == len(methods) * 3 * 10
        and all(
            (row["n"] >= 100 and row["q"] >= 2) == row["supported"]
            and ("observed" in row) == row["supported"]
            and (
                row["band"] != 9
                or not row["supported"]
                or all(p["n"] >= 30 for p in row["periods"])
            )
            for row in detail["bands"] + detail["receipts"]
        )
        and all(set(row["brier"]) == methods for row in detail["errors"])
        and len({r["country"] for r in detail["errors"]})
        == c["pre"]["audit"]["eligible"]["30"]["countries"]
        and set(detail["ranges"]) == {"10", "20", "30"}
        and all(
            v["adjusted"]["n"] == v["raw"]["n"] > 0
            and v["adjusted"]["width"] >= v["raw"]["width"]
            and v["latest"] >= 0
            for v in detail["ranges"].values()
        )
        and all(len(r["gamma"]) == 4 for r in detail["coefficients"])
        and {r["kind"] for r in detail["coefficients"]} == {"save", "spend"}
        and set(c["robustness"])
        == {
            "block3",
            "block10",
            "paths2000",
            "paths8000",
            "fee0",
            "fee1",
            "unflagged",
            "fill_tail",
            "fill_zero",
            "states3",
        }
        and all(
            set(v["effects"]) == set(c["comparisons"])
            for k, v in c["robustness"].items()
            if k != "states3"
        )
        and all(
            key in Path("paper/hindcast.typ").read_text("utf8")
            for key in (
                "HMM",
                "TILT",
                "CLIM",
                "RECAL",
                "GBM",
                "WB",
                "POOL",
                "USMC",
                "Brier components",
                "Table 7",
                "Table 8",
                "geography.svg",
                "coefficients.svg",
                "reliability.svg",
            )
        )
    )
