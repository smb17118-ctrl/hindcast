"""Run from the checkout root. Keep imports light for diagnostics."""

import argparse


def main():
    parser = argparse.ArgumentParser(prog="hindcast")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("doctor")
    sub.add_parser("demo")
    sub.add_parser("site-data")
    report = sub.add_parser("report")
    report.add_argument("--check", action="store_true")
    report.add_argument(
        "--private", action="store_true", help="Include the local publishing extension"
    )
    study = sub.add_parser("design-study")
    study.add_argument("--quick", action="store_true")
    study.add_argument("--workers", type=int)
    for action in ("reproduce", "dry-run", "unblind"):
        task = sub.add_parser(action)
        task.add_argument("--workers", type=int, default=4)
        if action == "reproduce":
            task.add_argument("--quick", action="store_true")
    sub.add_parser("freeze-check")
    sub.add_parser("data").add_argument("operation", choices=("fetch", "audit"))
    verify = sub.add_parser("verify")
    verify.add_argument("--milestone", type=int, choices=range(10), default=9)
    verify.add_argument("--private", action="store_true")
    args = parser.parse_args()
    if args.cmd in ("report", "site-data"):
        from .report import render

        return int(not render(getattr(args, "check", False), getattr(args, "private", False)))
    if args.cmd == "data":
        from .data import audit, fetch

        if args.operation == "fetch":
            print(f"Checked {fetch()}")
        else:
            result = audit()
            print("Input-only audit completed. Candidate questions:", result["questions"])
        return 0
    if args.cmd == "dry-run":
        from .files import load
        from .pipeline import run

        print("SCRAMBLED OUTCOMES, NOT RESULTS — INDEPENDENT DUMMY LABELS")
        settings = load("results/design_study/summary.json")
        run("results/blinded", settings["k"], settings["level"], "dummy", args.workers)
        return 0
    if args.cmd == "freeze-check":
        from .guard import RECORD, initial_check, replay_check

        print(
            "Verified archived release", replay_check()["freeze_commit"]
        ) if RECORD.exists() else print("Ready for initial analysis", initial_check())
        return 0
    if args.cmd == "unblind":
        from .guard import unblind

        unblind(args.workers)
        return 0
    if args.cmd == "reproduce":
        from .reproduce import reproduce

        return int(not reproduce(args.quick, args.workers))
    if args.cmd == "design-study":
        from .design import ROOT, execute

        execute(".cache/design" if args.quick else ROOT, args.quick, args.workers)
        return 0
    if args.cmd == "demo":
        from .pipeline import demo

        demo()
        return 0
    if args.cmd == "doctor":
        from .verify import doctor

        return int(not doctor())
    if args.cmd == "verify":
        from .verify import verify_project

        return int(not verify_project(args.milestone, args.private))


if __name__ == "__main__":
    raise SystemExit(main())
