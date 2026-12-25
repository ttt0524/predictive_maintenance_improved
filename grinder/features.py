"""Describing each segment by a few numbers that can be explained.

All are logarithms, so that a doubling counts equally at any level.
"""

import numpy as np

from .segmentation import split_run

FEATURES = ("Acoustic level", "Acoustic spikiness", "Spindle current")


def segment_features(ae_segment, ec_segment):
    ae = ae_segment.astype(float)
    ae -= ae.mean()
    squares = ae**2
    variance = squares.mean()
    kurtosis = (squares**2).mean() / variance**2  # 3 for plain noise, more with spikes
    ec_power = (ec_segment.astype(float) ** 2).mean()
    return np.log(variance) / 2, np.log(kurtosis), np.log(ec_power) / 2


def run_features(ae_signal, ec_signal):
    """Return an array of shape (segments, features).

    Raises ValueError for signals without variation or with missing values.
    """
    with np.errstate(divide="ignore", invalid="ignore"):
        rows = [segment_features(ae, ec) for ae, ec in zip(*split_run(ae_signal, ec_signal))]
    features = np.array(rows).reshape(-1, len(FEATURES))
    if not np.isfinite(features).all():
        raise ValueError("a signal is constant or has missing values")
    return features
