"""Fail closed on missing evidence. No network is required by these tests."""

import copy

import pytest

from hindcast import acceptance as review
from hindcast.files import load
from hindcast.provenance import archived_run, check_jobs, replay_ok, timeline
from hindcast.readme import check_link, documentation, setup_check
from hindcast.release_text import read, tracked
from hindcast.verify import unit_results


def test_release_lineage_and_checkout():
    assert timeline()
    assert setup_check()
    assert archived_run()["conclusion"] == "success"
    assert review.stored_replays()
    assert review.licenses()


def test_records_must_cover_every_file_and_job():
    record = copy.deepcopy(archived_run())
    record["jobs"]["container"]["steps"]["Run docker run --network none --rm hindcast"] = "skipped"
    with pytest.raises(ValueError, match="docker run"):
        check_jobs(record)
    quick = read(review.CHECKS / "quick.txt")
    assert not replay_ok(quick, quick=False)
    assert not replay_ok(quick.replace("PASS robustness.json", ""), quick=True)
    assert not replay_ok(quick + "\nFAIL out of tolerance", quick=True)


def test_document_targets_and_anchor_spelling():
    count, external = documentation()
    assert count > 0 and external
    files = set(tracked())
    for link in ("../README.md#lost", "../readme.md", "missing.txt", "file:///example.txt"):
        with pytest.raises(ValueError):
            check_link("docs/METHOD.md", link, files)


def test_required_notices_and_provenance_are_visible():
    doc = read("README.md")
    for label in (
        "claims",
        "check",
        "limitations",
        "registration",
        "Reproduction",
        "AI assistance",
    ):
        assert label.casefold() in doc.casefold()
    assert "docs/ACCEPTANCE_REPORT.md" in doc
    assert "docs/checks/quickstart.txt" in doc
    assert "../paper/hindcast.pdf" in read(review.OUTPUT)


def test_saved_render_and_drift(tmp_path, monkeypatch):
    claims = load(review.CLAIMS)
    assert review.current_document(claims)
    copy_path = tmp_path / "drift.md"
    copy_path.write_bytes(review.OUTPUT.read_bytes() + b"modified")
    monkeypatch.setattr(review, "OUTPUT", copy_path)
    assert not review.current_document(claims)
    with pytest.raises(ValueError):
        review.document(claims, {"Q1": "FAIL"})


def test_browser_evidence_and_thresholds():
    record = load(review.CHECKS / "browser.json")
    assert review.stored_web()
    assert review.axe_results(record["axe"])
    with pytest.raises(ValueError):
        review.axe_results(record["axe"][1:])
    record["axe"][0]["violations"].append({"impact": "serious"})
    assert not review.axe_results(record["axe"])
    for name, required in review.LIMITS.items():
        report = copy.deepcopy(record["lighthouse"])
        report["scores"][name] = required - 1
        assert not review.performance(report)
        report["required"][name] -= 1
        assert not review.performance(report)


@pytest.mark.parametrize("flag", ["skipped", "error", "failure"])
def test_unit_summary_refuses_partial_results(tmp_path, flag):
    xml = tmp_path / "tests.xml"
    xml.write_text(f'<testsuite><testcase name="t"><{flag}/></testcase></testsuite>')
    assert not unit_results(xml)
