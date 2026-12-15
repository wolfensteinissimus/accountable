"""Settings, the team's time zone, and the app's notion of "today", which tests can freeze.

Settings come only from the environment (spec §1, Settings); `scripts/env.mjs` loads `.env` into it
before the backend starts. A setting that is missing or wrong stops the app with its name, and the
message never repeats a value that may hold a password.
"""

from __future__ import annotations

import datetime as dt
import os
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = ROOT / "backend" / "data" / "accountable.db"

POSTGRES_SCHEMES = ("postgresql://", "postgres://")
DRIVER_SCHEME = "postgresql+psycopg://"
TRANSACTION_POOLER_PORT = 6543

_frozen: dt.datetime | None = None


class SettingError(ValueError):
    """A setting is missing or can't be used. The message names it."""


def _get(name: str) -> str | None:
    value = os.environ.get(name, "").strip()
    return value or None


def require(*names: str) -> None:
    """Stop with the names of any of these settings that aren't set."""
    missing = [name for name in names if _get(name) is None]
    if missing:
        raise SettingError(f"Missing setting: {', '.join(missing)}. Set it in .env or in the environment.")


def sqlite_path() -> Path:
    """The SQLite file, from ACCOUNTABLE_DB or the default under backend/data."""
    return Path(_get("ACCOUNTABLE_DB") or DEFAULT_DB).resolve()


def database_url() -> str | None:
    """The Postgres URL for SQLAlchemy, or None to use the SQLite file.

    ACCOUNTABLE_DB wins over DATABASE_URL, so a test that sets it can never reach the team's data.
    Supabase's `postgresql://` string is given psycopg as its driver. The transaction pooler
    (port 6543) is refused, because the advisory locks at startup only hold in the session pooler.
    """
    if _get("ACCOUNTABLE_DB"):
        return None
    url = _get("DATABASE_URL")
    if url is None:
        return None
    if url.startswith(POSTGRES_SCHEMES):
        url = DRIVER_SCHEME + url.split("://", 1)[1]
    elif not url.startswith(DRIVER_SCHEME):
        raise SettingError("DATABASE_URL must be a Postgres connection string starting with postgresql://.")
    try:
        port = urlsplit(url).port
    except ValueError:
        raise SettingError("DATABASE_URL has a port that isn't a number.") from None
    if port == TRANSACTION_POOLER_PORT:
        raise SettingError(
            "DATABASE_URL uses Supabase's transaction pooler (port 6543). "
            "Copy the session pooler string (port 5432) from Supabase's Connect dialog instead."
        )
    return url


def supabase_url() -> str:
    """The Supabase project's address, without a trailing slash: https, or http on 127.0.0.1 for the stand-in."""
    require("SUPABASE_URL")
    url = (_get("SUPABASE_URL") or "").rstrip("/")
    parts = urlsplit(url)
    if not parts.hostname:
        raise SettingError("SUPABASE_URL must be an address such as https://<project>.supabase.co.")
    if parts.scheme == "https" or (parts.scheme == "http" and parts.hostname == "127.0.0.1"):
        return url
    raise SettingError("SUPABASE_URL must start with https:// (http:// is allowed only on 127.0.0.1).")


def render_hostname() -> str | None:
    """The service's own host name, which Render sets in RENDER_EXTERNAL_HOSTNAME; None elsewhere."""
    return _get("RENDER_EXTERNAL_HOSTNAME")


def listen_address() -> tuple[str, int]:
    """Where `npm start` listens: every interface and Render's PORT on Render, else 127.0.0.1:8000."""
    on_render = _get("RENDER") is not None
    port = _get("PORT") or "8000"
    if not port.isdigit():
        raise SettingError("PORT must be a number.")
    return ("0.0.0.0" if on_render else "127.0.0.1"), int(port)


def timezone() -> dt.tzinfo:
    """The team's time zone from ACCOUNTABLE_TIMEZONE, or the computer's own without it."""
    name = _get("ACCOUNTABLE_TIMEZONE")
    if name is None:
        return dt.datetime.now().astimezone().tzinfo or dt.UTC
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise SettingError(
            f"ACCOUNTABLE_TIMEZONE {name!r} isn't a time zone this computer knows, such as Europe/London."
        ) from None


def now() -> dt.datetime:
    """The time in the team's time zone, without an offset or fractions of a second.

    A time frozen in process wins; otherwise ACCOUNTABLE_TODAY (YYYY-MM-DD) fixes the day
    at noon, so the end-to-end servers see the same data on any day.
    """
    if _frozen is not None:
        return _frozen
    fixed = _get("ACCOUNTABLE_TODAY")
    if fixed:
        return dt.datetime.combine(_parse_day(fixed), dt.time(12, 0))
    return dt.datetime.now(timezone()).replace(microsecond=0, tzinfo=None)


def _parse_day(value: str) -> dt.date:
    try:
        return dt.date.fromisoformat(value)
    except ValueError:
        raise SettingError(f"ACCOUNTABLE_TODAY must be a date as YYYY-MM-DD, not {value!r}") from None


def today() -> dt.date:
    return now().date()


def freeze(moment: dt.datetime | dt.date | None) -> None:
    """Freeze now() and today() at a moment; None unfreezes."""
    global _frozen
    if isinstance(moment, dt.date) and not isinstance(moment, dt.datetime):
        moment = dt.datetime.combine(moment, dt.time(12, 0))
    _frozen = moment
