"""Local static server for dist/ (SDD section 12): `python -m tools.serve [port] [--lan]`.

Serves on 127.0.0.1 only, unless `--lan` is given: then phones on the same Wi-Fi
can open http://<this computer's address>:<port>/ to try the game or run
Settings > Performance check (docs/PERFORMANCE.md). Over plain http on the LAN
the browser will not install the offline service worker; everything else works.
Build first with `python -m tools.build_web`.
"""

from __future__ import annotations

import functools
import http.server
import sys
from pathlib import Path

DIST = Path(__file__).resolve().parent.parent / "dist"


class Handler(http.server.SimpleHTTPRequestHandler):
    """Static files with the MIME types Pyodide needs."""

    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".wasm": "application/wasm"}

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        """Stay quiet (the UI test starts this server)."""


def main() -> None:
    """Serve dist/ until interrupted."""
    numbers = [arg for arg in sys.argv[1:] if arg.isdigit()]
    port = int(numbers[0]) if numbers else 8000
    host = "0.0.0.0" if "--lan" in sys.argv else "127.0.0.1"
    handler = functools.partial(Handler, directory=str(DIST))
    with http.server.ThreadingHTTPServer((host, port), handler) as server:
        print(f"serving {DIST} at http://{host}:{port}/", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
