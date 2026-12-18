from pathlib import Path

from hindcast import report
from hindcast.files import load
from hindcast.guard import RECORD, initial_check


def test_verified_report_and_refuse_second_run():
    import pytest

    assert load(RECORD)["unblindings"] == 1
    with pytest.raises(PermissionError, match="already started"):
        initial_check()
    assert report.render(check=True)
    c = report.ledger()
    assert len(c["comparisons"]) == 12
    assert len(c["robustness"]) == 10
    assert c["protocol"]["n"] == c["pre"]["audit"]["questions"]
    assert sum(x["n"] for x in c["high"]["periods"]) == c["high"]["n"]
    assert not c["protocol"]["dummy"]
    assert all(x["resolves"] > c["pre"]["audit"]["last"] for x in c["forward"])


def test_detects_stale_copy(tmp_path, monkeypatch):
    real_outputs = report.public_files
    bogus = tmp_path / "stale.md"
    bogus.write_text("altered")

    def with_stale(c):
        yield from real_outputs(c)
        yield Path(bogus), b"expected"

    monkeypatch.setattr(report, "public_files", with_stale)
    assert not report.render(check=True)
    assert bogus.read_text() == "altered"
