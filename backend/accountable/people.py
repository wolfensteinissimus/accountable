"""People: the one place a name comes from (R87), and recording who has signed in (sign-in.md §3)."""

from __future__ import annotations

import re
from typing import TYPE_CHECKING

from sqlalchemy import Connection
from sqlalchemy.dialects import postgresql, sqlite

from . import db

if TYPE_CHECKING:
    from .auth import Person

SAMPLE_DATA = "Sample data"
_SEPARATORS = re.compile(r"[._-]")


def display_name(email: str | None) -> str:
    """A person's name from their email: `priya.shah+crm@acme.com` is "Priya Shah", `priya@acme.com` is "priya".

    No email means the record came with the sample data, or from before sign-in existed.
    """
    if not email:
        return SAMPLE_DATA
    local = email.split("@", 1)[0].split("+", 1)[0]
    if not _SEPARATORS.search(local):
        return local or email
    words = [part[:1].upper() + part[1:] for part in _SEPARATORS.split(local) if part]
    return " ".join(words) or email


def initials(name: str) -> str:
    """The first letters of the first and last words, in capitals: "PS", or "P" for one word."""
    words = name.split()
    if not words:
        return ""
    if len(words) == 1:
        return words[0][:1].upper()
    return (words[0][:1] + words[-1][:1]).upper()


def upsert(conn: Connection, person: Person) -> None:
    """Add the person on their first request, or update their email if the token's has changed.

    One statement on both databases (INSERT ... ON CONFLICT), so two first requests at once can't clash.
    It writes only when something changed, so most requests leave the row alone.
    """
    dialect_insert = postgresql.insert if db.is_postgres(conn) else sqlite.insert
    stmt = dialect_insert(db.people).values(id=person.id, email=person.email)
    conn.execute(
        stmt.on_conflict_do_update(
            index_elements=[db.people.c.id],
            set_={"email": stmt.excluded.email},
            where=db.people.c.email != stmt.excluded.email,
        )
    )
