from __future__ import annotations

import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


DB_PATH = Path(
    os.environ.get(
        "SMARTBUS_DB_PATH",
        str(Path(__file__).resolve().parent.parent / "smartbus.db"),
    )
)
STATUSES = ("EMPTY", "CROWDED", "FULL")
DEMO_BUSES = (
    {
        "bus_id": "bus-101",
        "bus_number": "MH12-101",
        "route_name": "Pune Station to Hinjawadi",
        "route_stops": [
            "Pune Station",
            "Shivajinagar",
            "University Circle",
            "Baner",
            "Wakad",
            "Hinjawadi",
        ],
        "current_stop": "Pune Station",
        "next_stop": "Shivajinagar",
        "current_status": "EMPTY",
    },
    {
        "bus_id": "bus-102",
        "bus_number": "MH12-102",
        "route_name": "Swargate to Wakad",
        "route_stops": [
            "Swargate",
            "Pune Station",
            "Shivajinagar",
            "University Circle",
            "Aundh",
            "Wakad",
        ],
        "current_stop": "Shivajinagar",
        "next_stop": "University Circle",
        "current_status": "CROWDED",
    },
    {
        "bus_id": "bus-103",
        "bus_number": "MH12-103",
        "route_name": "Shivajinagar to Baner",
        "route_stops": [
            "Shivajinagar",
            "University Circle",
            "Aundh",
            "Baner",
        ],
        "current_stop": "Aundh",
        "next_stop": "Baner",
        "current_status": "FULL",
    },
)


def _connect(db_path: str | Path = DB_PATH) -> sqlite3.Connection:
    connection = sqlite3.connect(db_path, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database(db_path: str | Path = DB_PATH) -> None:
    with _connect(db_path) as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS buses (
                bus_id TEXT PRIMARY KEY,
                bus_number TEXT NOT NULL UNIQUE,
                route_name TEXT NOT NULL,
                route_stops TEXT NOT NULL,
                current_status TEXT NOT NULL
                    CHECK (current_status IN ('EMPTY', 'CROWDED', 'FULL')),
                current_stop TEXT NOT NULL,
                next_stop TEXT NOT NULL,
                last_updated TEXT NOT NULL,
                updated_by TEXT NOT NULL DEFAULT 'Demo conductor'
            );

            CREATE TABLE IF NOT EXISTS occupancy_updates (
                update_id TEXT PRIMARY KEY,
                bus_id TEXT NOT NULL,
                occupancy_status TEXT NOT NULL
                    CHECK (occupancy_status IN ('EMPTY', 'CROWDED', 'FULL')),
                previous_status TEXT,
                stop_name TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL,
                updated_by TEXT NOT NULL,
                FOREIGN KEY (bus_id) REFERENCES buses (bus_id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_occupancy_updates_bus_time
                ON occupancy_updates (bus_id, updated_at DESC);
            """
        )
        update_columns = {
            row["name"]
            for row in connection.execute("PRAGMA table_info(occupancy_updates)")
        }
        if "previous_status" not in update_columns:
            connection.execute(
                "ALTER TABLE occupancy_updates ADD COLUMN previous_status TEXT"
            )
        if "stop_name" not in update_columns:
            connection.execute(
                "ALTER TABLE occupancy_updates ADD COLUMN stop_name TEXT NOT NULL DEFAULT ''"
            )
        if connection.execute("SELECT COUNT(*) FROM buses").fetchone()[0] == 0:
            now = _timestamp()
            for bus in DEMO_BUSES:
                connection.execute(
                    """
                    INSERT INTO buses (
                        bus_id, bus_number, route_name, route_stops,
                        current_status, current_stop, next_stop, last_updated
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        bus["bus_id"],
                        bus["bus_number"],
                        bus["route_name"],
                        json.dumps(bus["route_stops"]),
                        bus["current_status"],
                        bus["current_stop"],
                        bus["next_stop"],
                        now,
                    ),
                )
                connection.execute(
                    """
                    INSERT INTO occupancy_updates (
                        update_id, bus_id, occupancy_status, previous_status,
                        stop_name, updated_at, updated_by
                    ) VALUES (?, ?, ?, NULL, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        bus["bus_id"],
                        bus["current_status"],
                        bus["current_stop"],
                        now,
                        "Demo conductor",
                    ),
                )


def _timestamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def get_buses(db_path: str | Path = DB_PATH) -> list[dict[str, Any]]:
    with _connect(db_path) as connection:
        rows = connection.execute(
            "SELECT * FROM buses ORDER BY bus_number"
        ).fetchall()
    buses = []
    for row in rows:
        bus = dict(row)
        bus["route_stops"] = json.loads(bus["route_stops"])
        buses.append(bus)
    return buses


def get_bus(bus_id: str, db_path: str | Path = DB_PATH) -> dict[str, Any] | None:
    return next((bus for bus in get_buses(db_path) if bus["bus_id"] == bus_id), None)


def update_occupancy(
    bus_id: str,
    status: str,
    updated_by: str = "Demo conductor",
    db_path: str | Path = DB_PATH,
    stop_name: str | None = None,
) -> str:
    normalized_status = status.upper()
    if normalized_status not in STATUSES:
        raise ValueError(f"Unsupported occupancy status: {status}")
    updated_at = _timestamp()
    with _connect(db_path) as connection:
        bus = connection.execute(
            "SELECT current_status, current_stop FROM buses WHERE bus_id = ?",
            (bus_id,),
        ).fetchone()
        if bus is None:
            raise ValueError(f"Unknown bus: {bus_id}")
        resolved_stop = stop_name or bus["current_stop"]
        if resolved_stop not in json.loads(
            connection.execute(
                "SELECT route_stops FROM buses WHERE bus_id = ?", (bus_id,)
            ).fetchone()["route_stops"]
        ):
            raise ValueError("Selected stop must be on the bus route.")
        cursor = connection.execute(
            """
            UPDATE buses
            SET current_status = ?, last_updated = ?, updated_by = ?
            WHERE bus_id = ?
            """,
            (normalized_status, updated_at, updated_by, bus_id),
        )
        if cursor.rowcount == 0:
            raise ValueError(f"Unknown bus: {bus_id}")
        connection.execute(
            """
            INSERT INTO occupancy_updates (
                update_id, bus_id, occupancy_status, previous_status,
                stop_name, updated_at, updated_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                bus_id,
                normalized_status,
                bus["current_status"],
                resolved_stop,
                updated_at,
                updated_by,
            ),
        )
    return updated_at


def update_stops(
    bus_id: str,
    current_stop: str,
    next_stop: str,
    db_path: str | Path = DB_PATH,
) -> None:
    with _connect(db_path) as connection:
        bus = connection.execute(
            "SELECT route_stops FROM buses WHERE bus_id = ?", (bus_id,)
        ).fetchone()
        if bus is None:
            raise ValueError(f"Unknown bus: {bus_id}")
        stops = json.loads(bus["route_stops"])
        if current_stop not in stops or next_stop not in stops:
            raise ValueError("Selected stops must be on the bus route.")
        if current_stop == next_stop:
            raise ValueError("Current stop and next stop must be different.")
        connection.execute(
            """
            UPDATE buses
            SET current_stop = ?, next_stop = ?
            WHERE bus_id = ?
            """,
            (current_stop, next_stop, bus_id),
        )


def get_updates(
    bus_id: str, limit: int = 12, db_path: str | Path = DB_PATH
) -> list[dict[str, Any]]:
    with _connect(db_path) as connection:
        rows = connection.execute(
            """
            SELECT update_id, bus_id, occupancy_status, previous_status,
                   stop_name, updated_at, updated_by
            FROM occupancy_updates
            WHERE bus_id = ?
            ORDER BY updated_at DESC, rowid DESC
            LIMIT ?
            """,
            (bus_id, limit),
        ).fetchall()
    return [dict(row) for row in rows]
