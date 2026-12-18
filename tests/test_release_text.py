"""Guard the difference between an assurance and a warning against one."""

from hindcast.release_text import claims, language_problems, omissions, references, tracked


def test_challenging_claims():
    assertions = [
        "Returns are guaranteed.",
        "You should invest this month.",
        "We promise a positive result.",
        "Timing is risk-free.",
        "Your money will last.",
        "No recommendation, but returns are guaranteed.",
        "We make no promise. You will earn this much.",
        "The recommended allocation is fixed.",
        "This appears safe.",
        "We cannot advise you, yet you must sell.",
    ]
    for sentence in assertions:
        assert list(language_problems(sentence)), sentence


def test_negation_and_bibliography():
    warnings = [
        "Never guaranteed.",
        "A forecast is not a promise.",
        "An outcome isn't guaranteed.",
        "No advice, recommendation or promise.",
        "We cannot guarantee a return.",
        "No finite-sample guarantee.",
        "A paper on the “safe withdrawal rate” in the literature.",
    ]
    for sentence in warnings:
        assert not list(language_problems(sentence)), sentence


def test_check_public_copy_against_research():
    assert not claims(tracked())
    assert not references()
    omitted = omissions("The audit ends in 2020.")
    assert {"tax omission", "fixed fee", "overlap", "misuse"} <= set(omitted)
