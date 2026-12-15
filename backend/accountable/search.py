"""The top bar's search: organizations, contacts and deals whose name contains the text (search.md).

Names are read through SQLAlchemy Core and compared in Python with `str.casefold()`, not with LIKE
or ILIKE: SQLite and Postgres ignore case differently, and SQLite only for unaccented letters. With
a few hundred records this is quick, and it gives the same results, in the same order, on both (R91).
"""

from __future__ import annotations

from collections.abc import Iterable

from sqlalchemy import Connection, RowMapping, select

from .db import contacts, deals, organizations

LIMIT = 5
MIN_LENGTH = 2


def _group(rows: Iterable[RowMapping], text: str, fields: tuple[str, ...]) -> dict:
    """Rows whose name contains `text` (already casefolded): those starting with it first, then the rest,
    each by casefolded name, then by id; the first LIMIT, and whether there are more."""
    matches = []
    for row in rows:
        name = row["name"].casefold()
        if text in name:
            matches.append((not name.startswith(text), name, row["id"], row))
    matches.sort(key=lambda m: m[:3])
    return {
        "items": [{k: row[k] for k in ("id", "name", *fields)} for *_, row in matches[:LIMIT]],
        "more": len(matches) > LIMIT,
    }


def search(conn: Connection, text: str) -> dict:
    """`{organizations, contacts, deals}`, each `{items, more}` (search.md §4, R90–R93)."""
    text = text.strip().casefold()
    if len(text) < MIN_LENGTH:
        return {group: {"items": [], "more": False} for group in ("organizations", "contacts", "deals")}

    org_name = organizations.c.name.label("organization_name")
    orgs = conn.execute(select(organizations.c.id, organizations.c.name, organizations.c.industry)).mappings()
    people = conn.execute(
        select(contacts.c.id, contacts.c.name, org_name).outerjoin(
            organizations, contacts.c.organization_id == organizations.c.id
        )
    ).mappings()
    deal_rows = conn.execute(
        select(deals.c.id, deals.c.name, org_name, deals.c.stage).outerjoin(
            organizations, deals.c.organization_id == organizations.c.id
        )
    ).mappings()
    return {
        "organizations": _group(orgs, text, ("industry",)),
        "contacts": _group(people, text, ("organization_name",)),
        "deals": _group(deal_rows, text, ("organization_name", "stage")),
    }
