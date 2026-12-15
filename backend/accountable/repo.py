"""Reads: list and detail queries, shaped for the API. Money leaves here in dollars.

Each record and activity carries `created_by` and `updated_by` as names ready to show (R88), from
one left join on `people` each. Lists ordered by name are sorted here in Python, ignoring case,
because SQLite and Postgres sort text differently (spec §3).
"""

from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import Connection, Row, Select, Table, and_, case, func, or_, select

from . import config
from .constants import OPEN_STAGES, STAGE_IDS, SYSTEM_TYPE_IDS
from .db import WHO, activities, contacts, deals, organizations, people
from .money import to_dollars
from .people import display_name

org_name = organizations.c.name.label("organization_name")
contact_name = contacts.c.name.label("contact_name")


def not_found(what: str) -> HTTPException:
    return HTTPException(status_code=404, detail=f"{what} not found")


def with_who(q: Select, table: Table) -> Select:
    """Adds the emails of who added and last changed each row of `table`, as `<field>_email`."""
    for field in WHO:
        person = people.alias(f"{table.name}_{field}")
        q = q.add_columns(person.c.email.label(f"{field}_email")).join_from(
            table, person, table.c[field] == person.c.id, isouter=True
        )
    return q


def who(m) -> dict:
    """`created_by` and `updated_by` as names; "Sample data" where there's nobody."""
    return {field: display_name(m[f"{field}_email"]) for field in WHO}


def by_name(rows: list[dict]) -> list[dict]:
    return sorted(rows, key=lambda r: (r["name"].casefold(), r["id"]))


def is_late(stage: str, close_date: str | None) -> bool:
    """R35: open, with a close date before today."""
    return stage in OPEN_STAGES and close_date is not None and close_date < config.today().isoformat()


def _deal_select():
    q = select(deals, org_name, contact_name).select_from(
        deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id).outerjoin(
            contacts, deals.c.contact_id == contacts.c.id
        )
    )
    return with_who(q, deals)


def deal_out(r: Row) -> dict:
    m = r._mapping
    value = to_dollars(m["value_cents"])
    return {
        "id": m["id"],
        "name": m["name"],
        "organization_id": m["organization_id"],
        "organization_name": m["organization_name"],
        "contact_id": m["contact_id"],
        "contact_name": m["contact_name"],
        "stage": m["stage"],
        "value": value,
        "probability": m["probability"],
        "expected_value": round(value * m["probability"] / 100, 2),
        "close_date": m["close_date"],
        "position": m["position"],
        "is_late": is_late(m["stage"], m["close_date"]),
        "created_at": m["created_at"],
        "updated_at": m["updated_at"],
        **who(m),
    }


def list_deals(conn: Connection, *where) -> list[dict]:
    stage_order = case({s: i for i, s in enumerate(STAGE_IDS)}, value=deals.c.stage)
    q = _deal_select().order_by(stage_order, deals.c.position)
    if where:
        q = q.where(*where)
    return [deal_out(r) for r in conn.execute(q)]


def get_deal(conn: Connection, deal_id: int) -> dict:
    r = conn.execute(_deal_select().where(deals.c.id == deal_id)).first()
    if r is None:
        raise not_found("Deal")
    return deal_out(r)


def deal_row(conn: Connection, deal_id: int) -> dict:
    r = conn.execute(select(deals).where(deals.c.id == deal_id)).first()
    if r is None:
        raise not_found("Deal")
    return dict(r._mapping)


# Organizations


def _org_out(r: Row) -> dict:
    m = r._mapping
    keys = ("id", "name", "website", "industry", "notes", "created_at", "updated_at")
    return {**{k: m[k] for k in keys}, **who(m)}


def list_organizations(conn: Connection) -> list[dict]:
    contact_counts = (
        select(contacts.c.organization_id.label("oid"), func.count().label("n"))
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    deal_counts = (
        select(
            deals.c.organization_id.label("oid"),
            func.count().label("n"),
            func.coalesce(func.sum(deals.c.value_cents).filter(deals.c.stage.in_(OPEN_STAGES)), 0).label("open_cents"),
        )
        .group_by(deals.c.organization_id)
        .subquery()
    )
    q = select(
        organizations,
        contact_counts.c.n.label("contact_count"),
        deal_counts.c.n.label("deal_count"),
        deal_counts.c.open_cents,
    ).select_from(
        organizations.outerjoin(contact_counts, contact_counts.c.oid == organizations.c.id).outerjoin(
            deal_counts, deal_counts.c.oid == organizations.c.id
        )
    )
    q = with_who(q, organizations)
    out = []
    for r in conn.execute(q):
        o = _org_out(r)
        o["contact_count"] = r.contact_count or 0
        o["deal_count"] = r.deal_count or 0
        o["open_value"] = to_dollars(r.open_cents)
        out.append(o)
    return by_name(out)


def get_organization(conn: Connection, org_id: int) -> dict:
    r = conn.execute(with_who(select(organizations), organizations).where(organizations.c.id == org_id)).first()
    if r is None:
        raise not_found("Organization")
    o = _org_out(r)
    o["contacts"] = list_contacts(conn, contacts.c.organization_id == org_id)
    o["deals"] = list_deals(conn, deals.c.organization_id == org_id)
    return o


def organization_exists(conn: Connection, org_id: int) -> bool:
    return conn.execute(select(organizations.c.id).where(organizations.c.id == org_id)).first() is not None


# Contacts


def _contact_select():
    q = select(contacts, org_name).select_from(
        contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id)
    )
    return with_who(q, contacts)


def _contact_out(r: Row) -> dict:
    m = r._mapping
    keys = (
        "id",
        "name",
        "email",
        "phone",
        "job_title",
        "organization_id",
        "organization_name",
        "status",
        "created_at",
        "updated_at",
    )
    return {**{k: m[k] for k in keys}, **who(m)}


def list_contacts(conn: Connection, *where) -> list[dict]:
    q = _contact_select()
    if where:
        q = q.where(*where)
    return by_name([_contact_out(r) for r in conn.execute(q)])


def get_contact(conn: Connection, contact_id: int) -> dict:
    r = conn.execute(_contact_select().where(contacts.c.id == contact_id)).first()
    if r is None:
        raise not_found("Contact")
    c = _contact_out(r)
    c["deals"] = list_deals(conn, deals.c.contact_id == contact_id)
    return c


def contact_row(conn: Connection, contact_id: int) -> dict | None:
    r = conn.execute(select(contacts).where(contacts.c.id == contact_id)).first()
    return dict(r._mapping) if r else None


def status_counts(conn: Connection) -> dict[str, int]:
    rows = conn.execute(select(contacts.c.status, func.count()).group_by(contacts.c.status)).all()
    counts = {"lead": 0, "qualified": 0, "customer": 0}
    counts.update({s: n for s, n in rows})
    return counts


def field_error(field: str, message: str) -> HTTPException:
    """A 422 in FastAPI's validation shape, for checks that need the database."""
    return HTTPException(status_code=422, detail=[{"loc": ["body", field], "msg": message, "type": "value_error"}])


# Activities and timelines (R52)


def _activity_select():
    deal_alias = deals.alias("d")
    q = select(activities, contacts.c.name.label("contact_name"), deal_alias.c.name.label("deal_name")).select_from(
        activities.outerjoin(contacts, activities.c.contact_id == contacts.c.id).outerjoin(
            deal_alias, activities.c.deal_id == deal_alias.c.id
        )
    )
    return with_who(q, activities)


def activity_out(r: Row) -> dict:
    m = r._mapping
    keys = (
        "id",
        "type",
        "description",
        "occurred_at",
        "contact_id",
        "contact_name",
        "deal_id",
        "deal_name",
        "follow_up_date",
        "done",
    )
    out = {k: m[k] for k in keys}
    out["done"] = bool(out["done"])
    out["system"] = m["type"] in SYSTEM_TYPE_IDS
    return {**out, **who(m)}


def get_activity(conn: Connection, activity_id: int) -> dict:
    r = conn.execute(_activity_select().where(activities.c.id == activity_id)).first()
    if r is None:
        raise not_found("Activity")
    return activity_out(r)


def timeline(conn: Connection, condition, limit: int | None = None) -> list[dict]:
    """Entries matching `condition`, newest first; entries at the same moment by newest id."""
    q = _activity_select().where(condition).order_by(activities.c.occurred_at.desc(), activities.c.id.desc())
    if limit:
        q = q.limit(limit)
    return [activity_out(r) for r in conn.execute(q)]


def _stage_changes_of(deal_ids):
    return and_(activities.c.type == "stage_change", activities.c.deal_id.in_(deal_ids))


def contact_timeline(conn: Connection, contact_id: int) -> list[dict]:
    """R52: the contact's own entries, plus the stage changes of deals they are now the main
    contact of, including changes made before they became the main contact."""
    their_deals = select(deals.c.id).where(deals.c.contact_id == contact_id)
    return timeline(conn, or_(activities.c.contact_id == contact_id, _stage_changes_of(their_deals)))


def deal_timeline(conn: Connection, deal_id: int) -> list[dict]:
    return timeline(conn, activities.c.deal_id == deal_id)


def organization_timeline(conn: Connection, org_id: int) -> list[dict]:
    """Everything from the organization's contacts' and deals' timelines, each entry once."""
    org_contacts = select(contacts.c.id).where(contacts.c.organization_id == org_id)
    org_deals = select(deals.c.id).where(deals.c.organization_id == org_id)
    contacts_deals = select(deals.c.id).where(deals.c.contact_id.in_(org_contacts))
    return timeline(
        conn,
        or_(
            activities.c.contact_id.in_(org_contacts),
            activities.c.deal_id.in_(org_deals),
            _stage_changes_of(contacts_deals),
        ),
    )
