"""Command line entry point: python cli.py {train,detect,dashboard,demo} --help"""

import argparse
import sys
import webbrowser

from grinder import config


def load_runs(directory):
    """Yield (name, feature matrix) per usable recording, reporting the others."""
    from grinder.data import find_recordings, load_signals
    from grinder.features import run_features

    recordings = find_recordings(directory)
    if not recordings:
        raise ValueError(f"No recordings found in {directory}")
    for recording in recordings:
        try:
            features = run_features(*load_signals(recording))
            if len(features) < config.POSITIONS:
                raise ValueError(f"shorter than {config.POSITIONS * config.SEGMENT_SECONDS:g} s")
        except (ValueError, OSError) as e:
            print(f"Skipped {recording.name}: {e}", file=sys.stderr)
        else:
            yield recording.name, features


def train(args):
    from grinder.detector import Detector

    runs = [features for _, features in load_runs(args.data)]
    Detector.fit(runs).save(args.model)
    print(f"Trained on {len(runs)} runs; model saved to {args.model}")


def detect(args):
    from grinder.detector import Detector, write_json

    results = Detector.load(args.model).results(load_runs(args.data))
    for run in results["runs"]:
        print(f"{run['name']}: {run['anomalous_share']:.1%} anomalous segments, {run['status']}")
    write_json(args.output, results)
    print(f"Results saved to {args.output}")


def demo(args):
    import numpy as np

    from grinder.detector import Detector, write_json
    from grinder.features import run_features
    from grinder.simulation import simulate_run, wear_schedule

    rng = np.random.default_rng(args.seed)
    print("Simulating runs; this takes less than a minute")
    normal = [run_features(*simulate_run(rng)) for _ in range(args.normal_runs)]
    monitored = [
        (f"Simulated run {i:02}", run_features(*simulate_run(rng, wear)))
        for i, wear in enumerate(wear_schedule(args.runs), start=1)
    ]
    write_json(args.output, Detector.fit(normal).results(monitored, simulated=True))
    print(f"Results saved to {args.output}")


def dashboard(args):
    from grinder.dashboard import create_server

    try:
        server = create_server(args.results, args.port)
    except FileNotFoundError:
        raise
    except OSError as e:
        raise ValueError(f"Cannot use port {args.port} ({e}); try another with --port") from e
    with server:
        url = f"http://localhost:{server.server_port}"
        print(f"Dashboard at {url} (press Ctrl+C to stop)", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def build_parser():
    parser = argparse.ArgumentParser(description="Anomalies in grinding runs")
    commands = parser.add_subparsers(dest="command", required=True)

    p = commands.add_parser("train", help="learn what is normal from recordings of normal runs")
    p.add_argument("--data", required=True, help="directory with recordings")
    p.add_argument("--model", default="model.json", help="output file")
    p.set_defaults(run=train)

    p = commands.add_parser("detect", help="find anomalous segments in recordings")
    p.add_argument("--data", required=True, help="directory with recordings")
    p.add_argument("--model", default="model.json", help="trained model")
    p.add_argument("--output", default="results.json", help="output file")
    p.set_defaults(run=detect)

    p = commands.add_parser("dashboard", help="show results in a browser")
    p.add_argument("--results", default=config.DEMO_RESULTS, help="default: the simulated demo")
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--no-browser", action="store_true", help="only print the address")
    p.set_defaults(run=dashboard)

    p = commands.add_parser("demo", help="regenerate the simulated demo results")
    p.add_argument("--normal-runs", type=int, default=20, help="runs to train on")
    p.add_argument("--runs", type=int, default=40, help="runs to monitor, with growing wear")
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--output", default=config.DEMO_RESULTS, help="output file")
    p.set_defaults(run=demo)
    return parser


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        args.run(args)
    except (ValueError, FileNotFoundError) as e:
        parser.exit(1, f"Error: {e}\n")


if __name__ == "__main__":
    main()
