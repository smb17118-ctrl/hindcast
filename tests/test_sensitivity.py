from dataclasses import replace

import numpy as np

from hindcast.pipeline import VARIANTS, sensitivity
from hindcast.worlds import synthetic


def test_every_branch_on_controlled_data():
    base = synthetic("REGIME", 14)
    p = replace(
        base, returns=base.returns[:7], features=base.features[:7], codes=(*base.codes[:6], "USA")
    )
    for label in VARIANTS:
        result = sensitivity(p, label, 0.2, 0.95, paths=18)
        assert result["n"] > 0
        assert all(0 <= v <= 1 for v in result["brier"].values())
        if label != "states3":
            assert len(result["effects"]) == 12
            assert np.isfinite(list(result["effects"].values())).all()
