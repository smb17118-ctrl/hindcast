"""Keep a portable, read-only summary of an actual browser audit."""

import hashlib
import json
from pathlib import Path

ROOT = Path("web/test-results")


def read(file):
    return json.loads((ROOT / file).read_bytes())


def snapshot():
    result = read("quality.json")
    if set(result["records"]) != {"smoke", "contrast", "axe", "e2e", "lighthouse"} or not all(
        result["records"].values()
    ):
        raise ValueError("Incomplete QA run")
    if result["index"] != hashlib.sha256(Path("web/dist/index.html").read_bytes()).hexdigest():
        raise ValueError("Site changed since measurement")
    contrast = read("contrast.json")
    result["contrast"] = {
        "pairs": len(contrast),
        "text_min": min(r["ratio"] for r in contrast if r["minimum"] == 4.5),
        "graphic_min": min(r["ratio"] for r in contrast if r["minimum"] == 3),
    }
    result["axe"] = read("axe.json")
    result["e2e"] = read("e2e.json")
    result["lighthouse"] = read("lighthouse/summary.json")
    if result["e2e"]["hash"] != result["hash"]:
        raise ValueError("Wrong ledger")
    result["details"] = (
        "Full HTML and JSON reports are produced by npm run quality in web/test-results/. "
        "The workflow uploads the same files as web-quality."
    )
    return result


if __name__ == "__main__":
    doc = snapshot()
    Path("docs/checks/browser.json").write_text(
        json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )
    print(doc["index"], doc["lighthouse"]["scores"])
