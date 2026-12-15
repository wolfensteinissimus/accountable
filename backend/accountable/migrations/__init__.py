"""Alembic migrations, configured here in code (there's no alembic.ini) and run at startup.

`upgrade(conn)` brings a database up to date inside the caller's transaction. A SQLite file from
before migrations existed (the MVP tables, no version table) is first stamped at 0001, so its data
is kept and only 0002 runs on it.
"""

from __future__ import annotations

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, inspect

HERE = Path(__file__).resolve().parent
MVP = "0001"
VERSION_TABLE = "alembic_version"


def config(conn: Connection) -> Config:
    cfg = Config()
    cfg.set_main_option("script_location", str(HERE))
    cfg.attributes["connection"] = conn
    return cfg


def _from_before_migrations(conn: Connection) -> bool:
    """A SQLite file the MVP made: its tables are there, with no version table."""
    if conn.dialect.name != "sqlite":
        return False
    names = set(inspect(conn).get_table_names())
    return "organizations" in names and VERSION_TABLE not in names


def upgrade(conn: Connection) -> None:
    cfg = config(conn)
    if _from_before_migrations(conn):
        command.stamp(cfg, MVP)
    command.upgrade(cfg, "head")
