from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import mimetypes
import os
import sqlite3
import ssl
import time
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

from smartbus.database import (
    DB_PATH,
    get_buses,
    get_updates,
    initialize_database,
    update_occupancy,
    update_stops,
)


WEB_ROOT = Path(__file__).resolve().parent / "smartbus" / "pwa"
MAX_REQUEST_BYTES = 16_384


class SmartBusServer(ThreadingHTTPServer):
    def __init__(
        self,
        server_address: tuple[str, int],
        request_handler: type[BaseHTTPRequestHandler],
        database_path: Path,
        conductor_password: str | None = None,
    ) -> None:
        self.database_path = database_path
        self.conductor_password = conductor_password
        super().__init__(server_address, request_handler)


class SmartBusHandler(BaseHTTPRequestHandler):
    server_version = "SmartBusDemo/1.0"
    server: SmartBusServer

    def _json(
        self,
        payload: object,
        status: int = 200,
        headers: dict[str, str] | None = None,
    ) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _error(self, message: str, status: int = 400) -> None:
        self._json({"error": message}, status)

    def _conductor_session(self) -> str | None:
        password = self.server.conductor_password
        if not password:
            return None
        timestamp = str(int(time.time()))
        signature = hmac.new(
            password.encode(), timestamp.encode(), hashlib.sha256
        ).hexdigest()
        return f"{timestamp}.{signature}"

    def _is_conductor_authenticated(self) -> bool:
        password = self.server.conductor_password
        if not password:
            return True
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
            token = cookie["smartbus_conductor"].value
            timestamp_text, signature = token.split(".", 1)
            timestamp = int(timestamp_text)
        except (CookieError, KeyError, ValueError):
            return False
        if abs(int(time.time()) - timestamp) > 12 * 60 * 60:
            return False
        expected = hmac.new(
            password.encode(), timestamp_text.encode(), hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(signature, expected)

    def _read_json(self) -> dict[str, object]:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError as error:
            raise ValueError("Invalid request size.") from error
        if length <= 0 or length > MAX_REQUEST_BYTES:
            raise ValueError("Request body must be between 1 byte and 16 KB.")
        try:
            payload = json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            raise ValueError("Request body must be valid JSON.") from error
        if not isinstance(payload, dict):
            raise ValueError("Request body must be a JSON object.")
        return payload

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/state":
            buses = get_buses(self.server.database_path)
            updates = {
                bus["bus_id"]: get_updates(
                    bus["bus_id"], limit=20, db_path=self.server.database_path
                )
                for bus in buses
            }
            self._json(
                {
                    "buses": buses,
                    "updates": updates,
                    "auth_required": self.server.conductor_password is not None,
                    "conductor_authenticated": self._is_conductor_authenticated(),
                }
            )
            return
        if parsed.path == "/api/health":
            self._json({"status": "ok"})
            return
        self._serve_static(parsed.path)

    def do_POST(self) -> None:
        try:
            payload = self._read_json()
            if self.path == "/api/conductor-login":
                username = payload.get("username")
                password = payload.get("password")
                configured_password = self.server.conductor_password
                if (
                    not configured_password
                    or username != "conductor"
                    or not isinstance(password, str)
                    or not hmac.compare_digest(password, configured_password)
                ):
                    self._error("Conductor credentials are incorrect.", 401)
                    return
                session = self._conductor_session()
                secure = "; Secure" if os.environ.get("RENDER") else ""
                self._json(
                    {"ok": True},
                    headers={
                        "Set-Cookie": (
                            f"smartbus_conductor={session}; HttpOnly; SameSite=Strict; "
                            f"Path=/; Max-Age=43200{secure}"
                        )
                    },
                )
                return
            if self.path == "/api/logout":
                secure = "; Secure" if os.environ.get("RENDER") else ""
                self._json(
                    {"ok": True},
                    headers={
                        "Set-Cookie": (
                            "smartbus_conductor=; HttpOnly; SameSite=Strict; "
                            f"Path=/; Max-Age=0{secure}"
                        )
                    },
                )
                return
            if self.path == "/api/status":
                if not self._is_conductor_authenticated():
                    self._error("Sign in as conductor before updating bus status.", 401)
                    return
                bus_id = payload.get("bus_id")
                status = payload.get("status")
                if not isinstance(bus_id, str) or not isinstance(status, str):
                    raise ValueError("bus_id and status are required.")
                updated_at = update_occupancy(
                    bus_id,
                    status,
                    updated_by="Demo conductor",
                    stop_name=payload.get("stop_name")
                    if isinstance(payload.get("stop_name"), str)
                    else None,
                    db_path=self.server.database_path,
                )
                self._json({"ok": True, "updated_at": updated_at})
                return
            if self.path == "/api/stops":
                if not self._is_conductor_authenticated():
                    self._error("Sign in as conductor before updating bus stops.", 401)
                    return
                bus_id = payload.get("bus_id")
                current_stop = payload.get("current_stop")
                next_stop = payload.get("next_stop")
                if not all(
                    isinstance(value, str)
                    for value in (bus_id, current_stop, next_stop)
                ):
                    raise ValueError("bus_id, current_stop and next_stop are required.")
                update_stops(
                    bus_id,
                    current_stop,
                    next_stop,
                    db_path=self.server.database_path,
                )
                self._json({"ok": True})
                return
            self._error("Endpoint not found.", 404)
        except ValueError as error:
            self._error(str(error), 400)
        except sqlite3.Error:
            self._error("The local database could not save this update.", 500)

    def _serve_static(self, requested_path: str) -> None:
        relative = unquote(requested_path).lstrip("/")
        if not relative:
            relative = "index.html"
        target = (WEB_ROOT / relative).resolve()
        if not target.is_relative_to(WEB_ROOT.resolve()) or not target.is_file():
            target = WEB_ROOT / "index.html"
        try:
            content = target.read_bytes()
        except OSError:
            self._error("Application file unavailable.", 404)
            return
        mime_type = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if target.suffix == ".webmanifest":
            mime_type = "application/manifest+json"
        self.send_response(200)
        self.send_header("Content-Type", f"{mime_type}; charset=utf-8")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Cache-Control", "no-cache")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; "
            "manifest-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; "
            "frame-ancestors 'none'",
        )
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def log_message(self, format: str, *args: object) -> None:
        print(f"[SmartBus] {self.address_string()} - {format % args}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the SmartBus mobile PWA demo.")
    parser.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    parser.add_argument(
        "--port", type=int, default=int(os.environ.get("PORT", "8000"))
    )
    parser.add_argument("--certfile", help="TLS certificate PEM file for HTTPS.")
    parser.add_argument("--keyfile", help="TLS private key PEM file for HTTPS.")
    args = parser.parse_args()
    if bool(args.certfile) != bool(args.keyfile):
        parser.error("--certfile and --keyfile must be provided together.")
    conductor_password = os.environ.get("SMARTBUS_CONDUCTOR_PASSWORD")
    if os.environ.get("RENDER") and not conductor_password:
        parser.error("Set SMARTBUS_CONDUCTOR_PASSWORD before deploying publicly.")
    database_path = Path(os.environ.get("SMARTBUS_DB_PATH", str(DB_PATH)))
    database_path.parent.mkdir(parents=True, exist_ok=True)
    initialize_database(database_path)
    server = SmartBusServer(
        (args.host, args.port),
        SmartBusHandler,
        database_path,
        conductor_password=conductor_password,
    )
    scheme = "http"
    if args.certfile:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(args.certfile, args.keyfile)
        server.socket = context.wrap_socket(server.socket, server_side=True)
        scheme = "https"
    print(f"SmartBus PWA is running at {scheme}://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping SmartBus.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
