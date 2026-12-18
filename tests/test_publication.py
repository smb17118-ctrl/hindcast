"""The deliverables refer to the original analysis and fail on altered copies."""

from pathlib import Path

from hindcast import publication
from hindcast.files import load, save
from hindcast.report import CLAIMS


def test_print_and_figure_integrity():
    c = load(CLAIMS)
    assert publication.research_tables(c)
    assert not publication.freshness(c)
    for path in ("paper/hindcast.typ", "docs/METHOD.md", "README.md", "docs/VENTURE.md"):
        text = Path(path).read_text(encoding="utf8")
        assert c["hash"] in text and "{{" not in text
    assert c["hash"] in Path("paper/figures/reliability.svg").read_text("utf8")
    assert all(o["supported"] == ("observed" in o) for o in c["detail"]["bands"])


def test_forged_printout(tmp_path, monkeypatch):
    bad = tmp_path / "print.pdf"
    bad.write_bytes(b"%PDF-broken")
    monkeypatch.setattr(publication, "ARTICLE", bad)
    assert str(bad) in publication.freshness(load(CLAIMS))


def test_stale_receipt_image(tmp_path, monkeypatch):
    bad = tmp_path / "figures.json"
    record = load(publication.GRAPHICS)
    record["outputs"]["docs/calculator.png"]["width"] -= 1
    save(bad, record)
    monkeypatch.setattr(publication, "GRAPHICS", bad)
    assert "docs/calculator.png" in publication.freshness(load(CLAIMS))


def test_identify_changed_source_bytes(tmp_path, monkeypatch):
    bad = tmp_path / "figures.json"
    record = load(publication.GRAPHICS)
    source = tmp_path / "copied.svg"
    raw = Path("brand/hindcast-icon.svg").read_bytes()
    assert b"\r" not in raw
    source.write_bytes(raw.replace(b"\n", b"\r\n"))
    record["inputs"][str(source)] = record["inputs"]["brand/hindcast-icon.svg"]
    save(bad, record)
    monkeypatch.setattr(publication, "GRAPHICS", bad)
    assert publication.freshness(load(CLAIMS)) == [f"{bad}: input changed: {source}"]
