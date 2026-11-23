import sqlite3
from pathlib import Path


def connect(data_dir: Path) -> sqlite3.Connection:
    # check_same_thread=False: FastAPI may run a request's dependency setup, the
    # endpoint and the teardown on different threadpool threads. Each request owns
    # its connection and uses it sequentially, so sharing across threads is safe.
    conn = sqlite3.connect(Path(data_dir) / "catalog.db", check_same_thread=False, timeout=5)
    conn.execute(
        "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)"
    )
    conn.commit()
    return conn


def get_setting(conn: sqlite3.Connection, key: str, default: str | None = None) -> str | None:
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row[0] if row else default


def set_setting(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?, ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (key, value),
    )
    conn.commit()
