"""What is normal at each point in a run."""

import numpy as np

from . import config


class PositionalBaseline:
    """Mean and spread of each feature, separately for each part of a run.

    Position is relative (0-100% of the run), so runs may differ in length. This
    also means that a run can only be judged once it has finished.
    """

    def __init__(self, means, spreads):
        self.means = np.asarray(means, dtype=float)  # shape (positions, features)
        self.spreads = np.asarray(spreads, dtype=float)

    @classmethod
    def fit(cls, runs, positions=config.POSITIONS):
        """Learn from the feature matrices of normal runs."""
        features = np.concatenate(runs)
        position = np.concatenate([_positions(len(run), positions) for run in runs])
        parts = [features[position == i] for i in range(positions)]
        if any(len(part) < 2 for part in parts):
            raise ValueError(f"normal runs need at least {positions} segments each")
        means = np.array([part.mean(axis=0) for part in parts])
        spreads = np.array([part.std(axis=0, ddof=1) for part in parts])
        # Few samples can look steadier than they are; do not trust a tiny spread
        return cls(means, np.maximum(spreads, np.median(spreads, axis=0) / 2))

    def deviations(self, run):
        """Distance from normal, in spreads, per segment and feature."""
        position = _positions(len(run), len(self.means))
        return (run - self.means[position]) / self.spreads[position]


def _positions(segments, positions):
    return np.arange(segments) * positions // segments


def score(deviations):
    """Anomaly score per segment; 0 is exactly as expected.

    This is the negative log-likelihood under independent normal distributions,
    leaving out the constant so that scores compare across positions.
    """
    return (deviations**2).sum(axis=1) / 2
