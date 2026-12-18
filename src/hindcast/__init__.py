"""Hindcast. Reconstructed forecasts for fixed rules in purchasing-power terms."""

import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[_var] = "1"

SEED = 20261217
