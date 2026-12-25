"""Settings shared across the package."""

from pathlib import Path

FRONTEND_DIRECTORY = Path(__file__).resolve().parent.parent / "frontend"
DEMO_RESULTS = FRONTEND_DIRECTORY / "data" / "demo.json"

# Recordings
AE_SAMPLING_RATE = 2_000_000  # acoustic emission, in Hz
EC_SAMPLING_RATE = 100_000  # electrical current of the spindle, in Hz
AE_FILENAME = "Sampling2000KHz_AEKi-0.parquet"
EC_FILENAME = (
    "Sampling100KHz_Irms_Grinding-Grinding spindle current L1-"
    "Grinding spindle current L2-Grinding spindle current L3-0.parquet"
)

SEGMENT_SECONDS = 0.05
# Number of parts a run is divided into; each has its own idea of what is normal.
# Runs need at least this many segments.
POSITIONS = 40
# Share of segments in normal runs that may be flagged as anomalous
FALSE_ALARM_RATE = 0.01
# A run is anomalous if its share of anomalous segments is more than this many
# standard deviations above the average of normal runs
RUN_LIMIT_DEVIATIONS = 3
