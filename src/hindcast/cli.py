"""Run from the checkout root. Keep imports light for diagnostics."""

import argparse


def main():
    parser = argparse.ArgumentParser(prog="hindcast")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("doctor")
    verify = sub.add_parser("verify")
    verify.add_argument("--milestone", type=int, choices=range(10), default=9)
    verify.add_argument("--private", action="store_true")
    args = parser.parse_args()
    if args.cmd == "doctor":
        from .verify import doctor

        return int(not doctor())
    if args.cmd == "verify":
        from .verify import verify_project

        return int(not verify_project(args.milestone, args.private))


if __name__ == "__main__":
    raise SystemExit(main())
