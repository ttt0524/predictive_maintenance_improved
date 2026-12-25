"""Splitting a run into short, time-aligned segments."""

from . import config


def split_signal(signal, sampling_rate):
    """Split a signal into rows of equal duration, dropping an incomplete tail."""
    size = round(sampling_rate * config.SEGMENT_SECONDS)
    count = len(signal) // size
    return signal[: count * size].reshape(count, size)


def split_run(ae_signal, ec_signal):
    """Return (ae_segments, ec_segments) with one row per segment."""
    ae_segments = split_signal(ae_signal, config.AE_SAMPLING_RATE)
    ec_segments = split_signal(ec_signal, config.EC_SAMPLING_RATE)
    count = min(len(ae_segments), len(ec_segments))
    return ae_segments[:count], ec_segments[:count]
