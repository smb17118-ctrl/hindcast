from pathlib import Path

import pytest

from hindcast import guard
from hindcast.reproduce import compare


def test_missing_freeze_and_replay(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    with pytest.raises(PermissionError, match="inventory"):
        guard.initial_check()
    with pytest.raises(PermissionError, match="archived"):
        guard.check_worker("reproduce")
    with pytest.raises(PermissionError, match="inventory"):
        guard.check_worker("initial")
    assert guard.check_worker("dummy") is None
    assert not Path("results").exists()


def test_annotated_tag_and_immutability(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(guard, "checked_inputs", lambda: None)
    a = "abcde"
    b = "f00ba"
    responses = {
        "status": "",
        "remote": guard.REMOTE,
        "cat-file": "tag",
        "log": "",
        "ls-remote": f"{a} refs/heads/main\n{b} refs/tags/prereg-v1\n{a} refs/tags/prereg-v1^{{}}",
    }

    def command(arg, *rest):
        if arg == "rev-parse":
            return b if rest[0].startswith("refs") else a
        return responses[arg]

    monkeypatch.setattr(guard, "git", command)
    assert guard.initial_check() == (a, b)
    for key, failure in [
        ("status", "dirty"),
        ("cat-file", "commit"),
        ("ls-remote", f"{a} refs/heads/main"),
        ("log", "prior"),
    ]:
        orig = responses[key]
        responses[key] = failure
        with pytest.raises(PermissionError):
            guard.initial_check()
        responses[key] = orig
    guard.LOCK.parent.mkdir()
    guard.LOCK.write_text("busy")
    with pytest.raises(PermissionError):
        guard.initial_check()
    with pytest.raises(PermissionError):
        guard.check_worker("initial")


def test_replay_is_strict():
    assert not list(compare([0.5], [0.5000001], 1e-6))
    assert list(compare([0.5], [0.501], 1e-6))
    assert list(compare([0.5], [float("nan")], 1e-6))
    assert list(compare({"verdict": "Supported"}, {"verdict": "Inconclusive"}, 1.0))
    assert list(compare({"a": 1}, {"b": 1}, 1.0))
    assert list(compare([True], [1], 1.0))
    assert list(compare([1], [1, 2], 1.0))
