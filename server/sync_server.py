#!/usr/bin/env python3
"""
Quick Math – self-hosted sync server (optional).

Pure Python 3.8+ standard library: no pip installs. Stores each user's progress in a SQLite file.
It also serves the app's files, so one command gives you the app + online sync on the same address.

    python3 server/sync_server.py                    # http://0.0.0.0:8080, serves the folder above server/
    python3 server/sync_server.py --port 9000 --db ~/qm-sync.db
    QM_SYNC_TOKEN=secret python3 server/sync_server.py   # only devices that know this server password may sync

API (used by progress.js):
    GET  /api/health                -> {"ok": true, "tokenRequired": bool}
    GET  /api/sync/<key>            -> stored blob, ETag = revision   (404 if nothing stored yet)
    PUT  /api/sync/<key>            -> store blob; send If-Match: <rev> (or "*" for first write); 409 if stale
The sync key is a long random secret made by the app. Only its SHA-256 hash is stored as the record id.
"""
import argparse
import hashlib
import json
import os
import re
import sqlite3
import sys
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

MAX_BODY = 8 * 1024 * 1024  # 8 MB per user is far more than years of runs
KEY_RE = re.compile(r"^[A-Za-z0-9_-]{20,128}$")
_lock = threading.Lock()


def open_db(path):
    db = sqlite3.connect(path, check_same_thread=False)
    db.execute(
        "CREATE TABLE IF NOT EXISTS blobs (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL, updated REAL NOT NULL)"
    )
    db.commit()
    return db


class Handler(SimpleHTTPRequestHandler):
    db = None
    token = None

    # ---- helpers ----
    def _cors(self):
        # The app may be opened from file:// or another host, so allow any origin.
        # No cookies are used; the secret sync key in the URL is the credential.
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, If-Match, X-QM-Token")
        self.send_header("Access-Control-Expose-Headers", "ETag")

    def _json(self, code, obj, etag=None):
        body = json.dumps(obj).encode() if not isinstance(obj, (bytes, bytearray)) else obj
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        if etag is not None:
            self.send_header("ETag", '"%s"' % etag)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _record_id(self):
        m = re.match(r"^/api/sync/([^/?#]+)$", self.path.split("?")[0])
        if not m or not KEY_RE.match(m.group(1)):
            return None
        return hashlib.sha256(m.group(1).encode()).hexdigest()

    def _token_ok(self):
        return not self.token or self.headers.get("X-QM-Token", "") == self.token

    # ---- routes ----
    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Access-Control-Max-Age", "86400")
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/api/health":
            return self._json(200, {"ok": True, "app": "quick-math-sync", "tokenRequired": bool(self.token)})
        if path.startswith("/api/"):
            if not self._token_ok():
                return self._json(401, {"error": "Wrong or missing server password"})
            rid = self._record_id()
            if not rid:
                return self._json(400, {"error": "Invalid sync key"})
            row = self.db.execute("SELECT rev, data FROM blobs WHERE id=?", (rid,)).fetchone()
            if not row:
                return self._json(404, {"error": "Nothing stored for this key yet"})
            return self._json(200, row[1].encode(), etag=row[0])
        return super().do_GET()  # static app files

    def do_PUT(self):
        if not self.path.startswith("/api/sync/"):
            return self._json(404, {"error": "Not found"})
        if not self._token_ok():
            return self._json(401, {"error": "Wrong or missing server password"})
        rid = self._record_id()
        if not rid:
            return self._json(400, {"error": "Invalid sync key"})
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            return self._json(413, {"error": "Body missing or too large"})
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw)
            assert isinstance(parsed, dict) and isinstance(parsed.get("data", {}).get("sessions"), list)
        except Exception:
            return self._json(400, {"error": "Not Quick Math progress data"})
        want = (self.headers.get("If-Match") or "").strip().strip('"')
        with _lock:
            row = self.db.execute("SELECT rev FROM blobs WHERE id=?", (rid,)).fetchone()
            cur = row[0] if row else None
            # If-Match "*" = first write for this key; otherwise it must name the current revision.
            ok = (cur is None) if want == "*" else (cur is not None and str(cur) == want)
            if not ok:
                return self._json(409, {"error": "Someone synced in between; pull and retry", "rev": cur})
            new_rev = (cur or 0) + 1
            self.db.execute(
                "INSERT INTO blobs(id, rev, data, updated) VALUES(?,?,?,?) "
                "ON CONFLICT(id) DO UPDATE SET rev=excluded.rev, data=excluded.data, updated=excluded.updated",
                (rid, new_rev, raw.decode(), time.time()),
            )
            self.db.commit()
        return self._json(200, {"ok": True, "rev": new_rev}, etag=new_rev)

    def end_headers(self):
        # static files: avoid stale app code after updates
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        # never log sync keys
        msg = fmt % args
        msg = re.sub(r"/api/sync/[^ ]+", "/api/sync/<key>", msg)
        sys.stderr.write("%s - %s\n" % (self.address_string(), msg))


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description="Quick Math sync server")
    ap.add_argument("--host", default="0.0.0.0")
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8080)))
    ap.add_argument("--db", default=os.path.join(here, "qm-sync.db"), help="SQLite file (default: server/qm-sync.db)")
    ap.add_argument("--app-dir", default=os.path.dirname(here), help="folder with index.html to serve (default: folder above server/)")
    args = ap.parse_args()

    Handler.db = open_db(os.path.expanduser(args.db))
    Handler.token = os.environ.get("QM_SYNC_TOKEN") or None
    httpd = ThreadingHTTPServer((args.host, args.port), partial(Handler, directory=args.app_dir))
    print("Quick Math sync server on http://%s:%d  (app: %s, db: %s%s)" % (
        "localhost" if args.host in ("0.0.0.0", "") else args.host, args.port, args.app_dir, args.db,
        ", server password ON" if Handler.token else ""))
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
