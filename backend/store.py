"""SQLite (WAL mode) persistence for append-only audit logs and villager field reports."""

import os
import sqlite3
from datetime import datetime, timezone
from typing import List


class GlacioHawkStore:
    """Lightweight SQLite store with WAL mode for concurrent reads/writes."""

    def __init__(self, db_path: str = "data/glaciohawk.db"):
        self.db_path = db_path
        if db_path != ":memory:":
            os.makedirs(os.path.dirname(db_path), exist_ok=True)
        self._conn = sqlite3.connect(db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL;")
        self._init_tables()

    def _init_tables(self) -> None:
        self._conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts TEXT NOT NULL,
                lake_id TEXT NOT NULL,
                actor TEXT NOT NULL,
                role TEXT NOT NULL,
                action TEXT NOT NULL,
                state TEXT NOT NULL,
                details TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS field_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts TEXT NOT NULL,
                user_id TEXT NOT NULL,
                village TEXT NOT NULL,
                observation TEXT NOT NULL
            );
            """
        )
        self._conn.commit()

    def append_audit(self, lake_id: str, actor: str, role: str, action: str, state: str, details: str) -> None:
        ts = datetime.now(timezone.utc).isoformat()
        self._conn.execute(
            "INSERT INTO audit_log (ts, lake_id, actor, role, action, state, details) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (ts, lake_id, actor, role, action, state, details),
        )
        self._conn.commit()

    def list_audit(self, limit: int = 100) -> List[dict]:
        rows = self._conn.execute(
            "SELECT id, ts, lake_id, actor, role, action, state, details FROM audit_log ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]

    def add_field_report(self, user_id: str, village: str, observation: str) -> dict:
        ts = datetime.now(timezone.utc).isoformat()
        cur = self._conn.execute(
            "INSERT INTO field_reports (ts, user_id, village, observation) VALUES (?, ?, ?, ?)",
            (ts, user_id, village, observation),
        )
        self._conn.commit()
        return {"id": cur.lastrowid, "ts": ts, "user_id": user_id, "village": village, "observation": observation}

    def list_field_reports(self, limit: int = 50) -> List[dict]:
        rows = self._conn.execute(
            "SELECT id, ts, user_id, village, observation FROM field_reports ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]

    def close(self) -> None:
        self._conn.close()
