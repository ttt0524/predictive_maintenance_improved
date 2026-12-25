"""Finding and loading recordings."""

from pathlib import Path
from typing import NamedTuple

import pandas as pd

from . import config


class Recording(NamedTuple):
    name: str
    ae_file: Path
    ec_file: Path


def find_recordings(directory):
    """Find every <name>/raw directory with both signals, sorted by name.

    Names that start with a timestamp therefore end up in order of time.
    """
    recordings = []
    for raw in Path(directory).rglob("raw"):
        recording = Recording(raw.parent.name, raw / config.AE_FILENAME, raw / config.EC_FILENAME)
        if recording.ae_file.is_file() and recording.ec_file.is_file():
            recordings.append(recording)
    return sorted(recordings)


def load_signals(recording):
    """Return the (acoustic emission, current) signals of a recording."""
    return tuple(
        pd.read_parquet(file).iloc[:, 0].to_numpy()
        for file in (recording.ae_file, recording.ec_file)
    )
