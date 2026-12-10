"""Settings and the app's notion of "today", which tests can freeze."""

from __future__ import annotations

import datetime as dt
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = ROOT / "backend" / "data" / "accountable.db"

_frozen: dt.datetime | None = None


def db_path() -> Path:
    """The SQLite file, from ACCOUNTABLE_DB or the default under backend/data."""
    return Path(os.environ.get("ACCOUNTABLE_DB") or DEFAULT_DB).resolve()


def now() -> dt.datetime:
    """Local time without seconds' fractions, or the frozen time in tests.

    A time frozen in process wins; otherwise ACCOUNTABLE_TODAY (YYYY-MM-DD) fixes the day
    at noon, so the end-to-end servers see the same data on any day.
    """
    if _frozen is not None:
        return _frozen
    fixed = os.environ.get("ACCOUNTABLE_TODAY")
    if fixed:
        return dt.datetime.combine(_parse_day(fixed), dt.time(12, 0))
    return dt.datetime.now().replace(microsecond=0)


def _parse_day(value: str) -> dt.date:
    try:
        return dt.date.fromisoformat(value)
    except ValueError:
        raise ValueError(f"ACCOUNTABLE_TODAY must be a date as YYYY-MM-DD, not {value!r}") from None


def today() -> dt.date:
    return now().date()


def freeze(moment: dt.datetime | dt.date | None) -> None:
    """Freeze now() and today() at a moment; None unfreezes."""
    global _frozen
    if isinstance(moment, dt.date) and not isinstance(moment, dt.datetime):
        moment = dt.datetime.combine(moment, dt.time(12, 0))
    _frozen = moment
