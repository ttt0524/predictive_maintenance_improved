"""Judging segments and runs against a baseline of normal runs."""

import json
from pathlib import Path

import numpy as np

from . import config
from .baseline import PositionalBaseline, score
from .features import FEATURES

MINIMUM_RUNS = 5


class Detector:
    def __init__(self, baseline, segment_threshold, share_limit):
        self.baseline = baseline
        self.segment_threshold = segment_threshold  # on the score of a segment
        self.share_limit = share_limit  # on the share of anomalous segments in a run

    @classmethod
    def fit(cls, runs, positions=config.POSITIONS):
        """Learn from the feature matrices of normal runs."""
        if len(runs) < MINIMUM_RUNS:
            raise ValueError(f"at least {MINIMUM_RUNS} normal runs are needed, found {len(runs)}")
        # Judge each run by a baseline that has not seen it, as new runs will be
        scores = []
        for i, run in enumerate(runs):
            others = PositionalBaseline.fit(runs[:i] + runs[i + 1 :], positions)
            scores.append(score(others.deviations(run)))
        threshold = np.quantile(np.concatenate(scores), 1 - config.FALSE_ALARM_RATE)
        shares = [np.mean(s > threshold) for s in scores]
        limit = np.mean(shares) + config.RUN_LIMIT_DEVIATIONS * np.std(shares, ddof=1)
        return cls(PositionalBaseline.fit(runs, positions), float(threshold), float(limit))

    def judge(self, name, run):
        """Judge one run. `drivers` holds the most deviating feature per segment."""
        deviations = self.baseline.deviations(run)
        scores = score(deviations).round(3)  # as stored, so the dashboard agrees
        share = float(np.mean(scores > self.segment_threshold))
        return {
            "name": name,
            "status": "anomalous" if share > self.share_limit else "normal",
            "anomalous_share": share,
            "scores": scores.tolist(),
            "drivers": np.abs(deviations).argmax(axis=1).tolist(),
        }

    def results(self, runs, simulated=False):
        """Judge (name, feature matrix) pairs, in the format the dashboard reads."""
        return {
            "simulated": simulated,
            "segment_seconds": config.SEGMENT_SECONDS,
            "segment_threshold": self.segment_threshold,
            "share_limit": self.share_limit,
            "features": FEATURES,
            "runs": [self.judge(name, run) for name, run in runs],
        }

    def save(self, path):
        write_json(
            path,
            {
                "features": FEATURES,
                "segment_seconds": config.SEGMENT_SECONDS,
                "segment_threshold": self.segment_threshold,
                "share_limit": self.share_limit,
                "means": self.baseline.means.tolist(),
                "spreads": self.baseline.spreads.tolist(),
            },
        )

    @classmethod
    def load(cls, path):
        try:
            saved = json.loads(Path(path).read_text())
            settings = (tuple(saved["features"]), saved["segment_seconds"])
            baseline = PositionalBaseline(saved["means"], saved["spreads"])
            detector = cls(baseline, saved["segment_threshold"], saved["share_limit"])
        except (ValueError, KeyError, TypeError) as e:
            raise ValueError(f"{path} is not a model file") from e
        if settings != (FEATURES, config.SEGMENT_SECONDS):
            raise ValueError(f"{path} was trained with other features or segments; train it again")
        return detector


def write_json(path, content):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(content))
