# Predictive maintenance for industrial grinders

A design for spotting trouble in an industrial grinder from its acoustic emission and spindle current. For each grinding run it shows:

- **how much** of the run was anomalous,
- **where** in the run it happened, and
- **how that changes** from run to run.

A lasting rise, or anomalies that keep returning at the same point, is a reason to inspect the machine.

## Background

This is a concept inspired by the approach to anomaly detection I developed with my co-authors and presented as a [paper at WITS 2024](https://www.dfki.de/fileadmin/user_upload/import/17561_ce1105_aecc4344cf7a4310a3997f782ce39fdd.pdf). In that paper, I devised the underlying concept -- including dashboard visuals -- as well as built the backend. Credit for the original dashboard implementation goes to the second author. The contributions of my remaining co-authors as well as the providers of the raw testing data used in the original paper are gratefully acknowledged. All data in this repository is synthetic and separate from that original dataset.

The current implementation keeps the visual interpretability of the original alongside its ease of training, considering each combination of grinder and product may need a different model. It has been expanded by baking position-awareness into the anomaly-detection model, such that each segment of a run is compared to training segments in a similar context. In line with the emphasis on ease of training, the original combination of Gaussian mixture model (GMM) and convolutional autoencoder (CAE) has been replaced by a table, which functions as a very simple GMM that records mean and spread per position, at the same time requiring minimal training data. In addition, there is now more emphasis on visualising trends in anomalousness across runs.

## Try it

```
pip install -r requirements.txt
python cli.py dashboard
```

This opens the dashboard with simulated runs in which wear grows gradually. `python cli.py demo` generates them again.

## How it works

1. **Segments:** each run is split into segments of 50 ms.
2. **Features:** three numbers describe a segment: acoustic level, acoustic spikiness and spindle current.
3. **Baseline:** a run is divided into 40 parts. For each part, the baseline holds the mean and spread of every feature in normal runs.
4. **Segment score:** how far a segment is from what is normal *at that point in the run*. The threshold is set so that about 1% of the segments in normal runs exceed it.
5. **Run verdict:** a run is anomalous if its share of anomalous segments is well above that of normal runs.

### Design choices

- **Position-awareness.** A level that is normal while roughing can be a fault while finishing. A model that ignores position misses this; see the first test in tests/test_detector.py.
- **Explainability by design.** Every anomaly can be traced to the feature that deviated most. The model is a JSON table of means and spreads.
- **No data leakage.** Thresholds are computed from normal runs that were each left out of the baseline in turn, not from the runs being judged.
- **One source of truth.** The backend sets the thresholds and the dashboard reads them from the results.
- **Modular separation of steps.** Each step above is its own module, so it can be replaced without affecting the others.

### Limitations

- The current design has not been validated on real recordings -- all simulated runs are synthetic and purely for illustration.
- It shows that a machine is drifting from normal but cannot predict when a part will fail.
- Position is relative to the length of a run, so a run can only be judged once it has finished. In other words, the assumption is that runs follow the same grinding procedure.

## Using your own recordings

```
python cli.py train --data NORMAL_RUNS --model model.json
python cli.py detect --data NEW_RUNS --model model.json --output results.json
python cli.py dashboard --results results.json
```

Every recording is a directory `<name>/raw` holding two parquet files, with the signal in the first column. Runs are shown in order of name, so start names with a timestamp. File names, sampling rates and other settings are in grinder/config.py.

## Dashboard

- **Overview:** the trend from run to run, and the position of the anomalous segments in every run.
- **Replay:** plays runs back segment by segment. Bars above the axis are anomalous and bars below it normal; the longer the bar, the more so.

## Structure

- **cli.py:** the commands above
- **grinder/data.py, segmentation.py, features.py, baseline.py, detector.py:** the steps from recording to verdict, in that order
- **grinder/simulation.py:** the invented runs for the demo
- **grinder/dashboard.py:** serves the dashboard
- **frontend/:** the dashboard; `main.js` connects `overview.js` and `replay.js`, which share `results.js`
- **tests/:** run with `python -m pytest`
