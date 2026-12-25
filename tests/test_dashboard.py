import json
import threading
from urllib.request import urlopen

import pytest

from grinder.dashboard import create_server


def test_dashboard_serves_the_page_and_the_chosen_results(tmp_path):
    results = tmp_path / "mine.json"
    results.write_text('{"runs": []}')
    with create_server(results, port=0) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}"
        try:
            with urlopen(url) as page:
                assert b"Grinding runs" in page.read()
            with urlopen(f"{url}/results.json") as response:
                assert json.load(response) == {"runs": []}
        finally:
            server.shutdown()


def test_missing_results_are_reported(tmp_path):
    with pytest.raises(FileNotFoundError):
        create_server(tmp_path / "none.json", port=0)
