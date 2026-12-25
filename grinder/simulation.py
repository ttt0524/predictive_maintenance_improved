"""Invented grinding runs, to demonstrate the system without real recordings.

The phases, levels and wear below are made up for illustration. They are not
fitted to measurements and say nothing about how a real machine behaves.
"""

import numpy as np

from . import config

# (end of the phase as a share of the run, acoustic level, spindle current)
PHASES = (
    (0.10, 0.2, 2.0),  # approach
    (0.60, 1.0, 6.0),  # roughing
    (0.90, 0.5, 4.0),  # finishing
    (1.00, 0.3, 2.5),  # spark-out
)
WEAR_START, WEAR_END = 0.70, 0.90  # the part of a run where wear shows first


def simulate_run(rng, wear=0.0, seconds=8.0):
    """Return (ae_signal, ec_signal) of one run. Wear goes from 0 (none) to 1."""
    segments = round(seconds * rng.uniform(0.95, 1.05) / config.SEGMENT_SECONDS)
    position = (np.arange(segments) + 0.5) / segments

    ends = np.array([end for end, _, _ in PHASES])
    ends[:-1] += rng.normal(0, 0.004, len(PHASES) - 1)  # phases never last exactly as long
    phase = np.minimum(np.searchsorted(ends, position), len(PHASES) - 1)
    ae_level = np.array([level for _, level, _ in PHASES])[phase]
    ec_level = np.array([level for _, _, level in PHASES])[phase]

    # Wear raises the levels in one part of the run, which widens as wear grows
    affected = (position > WEAR_START - 0.3 * wear**2) & (position < WEAR_END)
    ae_level = ae_level * rng.normal(1, 0.05, segments) * (1 + 0.6 * wear * affected)
    ec_level = ec_level * rng.normal(1, 0.02, segments) * (1 + 0.1 * wear * affected)

    ae_size = round(config.AE_SAMPLING_RATE * config.SEGMENT_SECONDS)
    ec_size = round(config.EC_SAMPLING_RATE * config.SEGMENT_SECONDS)
    ae = rng.standard_normal((segments, ae_size), dtype=np.float32)
    # Occasional spikes, more of them with wear
    for i, count in enumerate(rng.poisson(3 + 40 * wear * affected)):
        ae[i, rng.integers(0, ae_size, count)] *= 8
    ae *= ae_level[:, None].astype(np.float32)
    ec = 1 + 0.05 * rng.standard_normal((segments, ec_size), dtype=np.float32)
    ec *= ec_level[:, None].astype(np.float32)
    return ae.ravel(), ec.ravel()


def wear_schedule(runs, healthy_share=0.4):
    """Wear per run: none at first, then growing steadily to 1."""
    healthy = round(runs * healthy_share)
    return np.concatenate([np.zeros(healthy), np.linspace(0, 1, runs - healthy + 1)[1:]])
