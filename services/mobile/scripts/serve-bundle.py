#!/usr/bin/env python3
"""Serves the exported bundle the way the native shell has to serve it.

A static export writes one file per route, and a dynamic route only gets the
placeholder segment `generateStaticParams` named. Real ids exist only at
runtime, so something has to map `/trips/42/` onto `/trips/_id/index.html`.

On Android that job belongs to the WebView's asset loader. This script is the
same rule in Python so the behaviour can be verified before any native code is
written, and so the Android implementation has a reference to match.
"""

import http.server
import os
import re
import socketserver
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else "/srv/www"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 3300

# Ordered: the longest pattern has to win, or a two-segment route collapses
# into the one-segment rule.
REWRITES = [
    (re.compile(r"^/trips/[^/]+/timeline/[^/]+(/.*)?$"), r"/trips/_id/timeline/_id\1"),
    (re.compile(r"^/trips/[^/]+(/.*)?$"), r"/trips/_id\1"),
    (re.compile(r"^/auth/reset-password/[^/]+(/.*)?$"), r"/auth/reset-password/_key\1"),
    (re.compile(r"^/auth/verify-email/[^/]+(/.*)?$"), r"/auth/verify-email/_key\1"),
    (re.compile(r"^/share/[^/]+(/.*)?$"), r"/share/_token\1"),
]


def on_disk(path: str) -> bool:
    candidate = os.path.join(ROOT, path.lstrip("/"))
    return os.path.isfile(candidate) or os.path.isfile(os.path.join(candidate, "index.html"))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]

        # Only rewrite when the literal path is absent, so real routes such as
        # /trips/new/ are never shadowed by the placeholder.
        if not on_disk(clean):
            for pattern, replacement in REWRITES:
                if pattern.match(clean):
                    rewritten = pattern.sub(replacement, clean)
                    if on_disk(rewritten):
                        self.log_message("rewrite %s -> %s", clean, rewritten)
                        path = rewritten
                        break

        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s\n" % (fmt % args))


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    with Server(("0.0.0.0", PORT), Handler) as httpd:
        sys.stderr.write(f"serving {ROOT} on {PORT}\n")
        httpd.serve_forever()
