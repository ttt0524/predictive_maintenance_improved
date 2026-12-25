import json

import numpy as np
import pandas as pd
import pytest

import cli
from grinder import config
from grinder.detector import Detector
from grinder.features import run_features
from grinder.segmentation import split_run
from grinder.simulation import simulate_run


def feature_run(rng, segments=200, fault=None):
    """One feature that is high in the first half of a run and low in the second."""
    run = np.where(np.arange(segments) < segments // 2, 10.0, 0.0) + rng.normal(size=segments)
    if fault:
        run[fault] = 10.0  # normal in the first half, but not in the second
    return run[:, None]


def test_position_reveals_a_fault_that_is_normal_elsewhere_in_the_run():
    rng = np.random.default_rng(0)
    normal = [feature_run(rng) for _ in range(20)]
    faulty = feature_run(rng, segments=240, fault=slice(180, 200))

    aware = Detector.fit(normal).judge("faulty", faulty)
    flagged = np.array(aware["scores"]) > Detector.fit(normal).segment_threshold
    assert aware["status"] == "anomalous"
    assert flagged[180:200].all()

    unaware = Detector.fit(normal, positions=1)
    assert unaware.judge("faulty", faulty)["status"] == "normal"


def test_segments_are_aligned_and_incomplete_tail_is_dropped():
    ae, ec = split_run(np.arange(250_000), np.arange(16_000))  # 2.5 and 3.2 segments
    assert ae.shape == (2, 100_000) and ec.shape == (2, 5_000)
    assert ae[1, 0] == 100_000 and ec[1, 0] == 5_000


def test_constant_signal_is_rejected():
    with pytest.raises(ValueError, match="constant"):
        run_features(np.ones(200_000), np.ones(10_000))


def test_train_and_detect_on_recordings(tmp_path, capsys):
    rng = np.random.default_rng(0)

    def write(directory, wear=0.0, seconds=2.4):
        raw = tmp_path / directory / "raw"
        raw.mkdir(parents=True)
        for name, signal in zip(
            (config.AE_FILENAME, config.EC_FILENAME), simulate_run(rng, wear, seconds)
        ):
            pd.DataFrame({"signal": signal}).to_parquet(raw / name)

    for i in range(6):
        write(f"normal/{i}")
    write("new/worn", wear=1.0)
    write("new/short", seconds=0.5)
    model, output = str(tmp_path / "model.json"), tmp_path / "results.json"
    cli.main(["train", "--data", str(tmp_path / "normal"), "--model", model])
    cli.main(["detect", "--data", str(tmp_path / "new"), "--model", model, "--output", str(output)])

    results = json.loads(output.read_text())
    assert [run["name"] for run in results["runs"]] == ["worn"]
    assert results["runs"][0]["status"] == "anomalous"
    assert not results["simulated"]
    assert "Skipped short" in capsys.readouterr().err
