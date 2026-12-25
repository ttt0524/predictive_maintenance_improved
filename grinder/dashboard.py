"""Serving the dashboard to a browser on this computer."""

import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import config


class _Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, results, **kwargs):
        self.results = results
        super().__init__(*args, **kwargs)

    def translate_path(self, path):
        # The page always asks for results.json, wherever the file really is
        if path.split("?")[0] == "/results.json":
            return str(self.results)
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")  # always show the latest results
        super().end_headers()

    def log_message(self, *args):
        pass


def create_server(results=config.DEMO_RESULTS, port=8000):
    """Return a server that only this computer can reach. Port 0 picks a free one."""
    results = Path(results).resolve()
    if not results.is_file():
        raise FileNotFoundError(f"No results file at {results}")
    handler = functools.partial(
        _Handler, directory=str(config.FRONTEND_DIRECTORY), results=results
    )
    return ThreadingHTTPServer(("127.0.0.1", port), handler)
