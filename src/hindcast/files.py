"""Deterministic, finite JSON with a single writer per artifact."""

import hashlib
import json
from pathlib import Path

import numpy as np


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def _normal(value):
    if isinstance(value, np.ndarray):
        return value.tolist()
    if isinstance(value, np.generic):
        return value.item()
    raise TypeError(type(value))


def encode(obj, compact=False):
    return (
        json.dumps(
            obj,
            default=_normal,
            sort_keys=True,
            indent=None if compact else 2,
            separators=(",", ":") if compact else None,
            allow_nan=False,
            ensure_ascii=False,
        )
        + "\n"
    ).encode()


def save(path, value, compact=False):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(encode(value, compact))


def load(path):
    return json.loads(Path(path).read_bytes())
