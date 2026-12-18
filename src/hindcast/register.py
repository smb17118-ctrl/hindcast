"""Write the one-time public protocol. After the tag this module can only check it."""

import hashlib
import platform
from importlib.metadata import version
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, StrictUndefined

from . import SEED
from .files import encode, load, save, sha
from .guard import FREEZE, RAW, RECORD, TAG, frozen_hashes, git, insist

CLAIMS = Path("results/claims.json")
PROTOCOL = Path("PREREGISTRATION.md")
LANGUAGE = "templates/language.json"


def template(name, **items):
    env = Environment(
        loader=FileSystemLoader("templates"),
        undefined=StrictUndefined,
        autoescape=False,
        keep_trailing_newline=True,
        trim_blocks=True,
        lstrip_blocks=True,
    )
    return env.get_template(name).render(**items)


def pre_inputs():
    return dict(
        audit=load("results/data_audit/summary.json"),
        design=load("results/design_study/summary.json"),
        source=load("data/manifest.json"),
        seed=SEED,
        lock=sha("uv.lock"),
        language=sha(LANGUAGE),
    )


def compile_protocol(pre):
    digest = hashlib.sha256(encode(pre)).hexdigest()
    return template("protocol.md.j2", **pre, digest=digest).encode("utf8")


def registration_ok():
    pre = load(CLAIMS)["pre"]
    return (
        all(pre[k] == v for k, v in pre_inputs().items())
        and compile_protocol(pre) == PROTOCOL.read_bytes()
        and frozen_hashes() == load(FREEZE)
        and sha(RAW) == pre["source"]["sha256"]
    )


def register():
    insist(not git("tag", "--list", TAG) and not RECORD.exists(), "Registration is immutable")
    pre = pre_inputs()
    pre["versions"] = {
        name: version(name)
        for name in ("numpy", "pandas", "numba", "scikit-learn", "scipy", "openpyxl")
    }
    pre["versions"]["Python"] = platform.python_version()
    save(CLAIMS, {"pre": pre})
    PROTOCOL.write_bytes(compile_protocol(pre))
    save(FREEZE, frozen_hashes())
    insist(registration_ok(), "Stale registration")


if __name__ == "__main__":
    register()
