"""Business rules (spec R31–R35, R40–R43, R72, R88). Every stage change, from the board or the
edit form, goes through change_stage, so both behave the same.

Every write takes `by`, the id of the person making the request: it's recorded as `created_by` on
an insert and as `updated_by` wherever `updated_at` is set (R88). Anything that changes the board's
order takes the board's lock first (pipeline.md).
"""

from __future__ import annotations

from sqlalchemy import Connection, and_, delete, func, insert, select, update

from . import config
from .constants import STAGE_LABEL, STAGE_PROBABILITY, STATUS_LABEL, STATUS_RANK
from .db import activities, board_lock, contacts, deals, organizations


def now_iso() -> str:
    return config.now().isoformat()


# Board positions: a dense 0..n-1 order within each stage.


def column_size(conn: Connection, stage: str, exclude: int | None = None) -> int:
    q = select(func.count()).where(deals.c.stage == stage)
    if exclude is not None:
        q = q.where(deals.c.id != exclude)
    return conn.execute(q).scalar_one()


def close_gap(conn: Connection, stage: str, position: int) -> None:
    conn.execute(
        update(deals)
        .where(and_(deals.c.stage == stage, deals.c.position > position))
        .values(position=deals.c.position - 1)
    )


def open_slot(conn: Connection, stage: str, position: int) -> None:
    conn.execute(
        update(deals)
        .where(and_(deals.c.stage == stage, deals.c.position >= position))
        .values(position=deals.c.position + 1)
    )


# Timeline entries written by the system.


def stamps(by: str) -> dict:
    """The fields an insert sets: when, and who added and last changed it."""
    stamp = now_iso()
    return {"created_at": stamp, "updated_at": stamp, "created_by": by, "updated_by": by}


def changed(by: str) -> dict:
    """The fields an update sets."""
    return {"updated_at": now_iso(), "updated_by": by}


def locked_deal(conn: Connection, deal_id: int) -> dict | None:
    """The deal's row, read after taking the board's lock, so its position can't change under us."""
    board_lock(conn)
    r = conn.execute(select(deals).where(deals.c.id == deal_id)).first()
    return dict(r._mapping) if r else None


def add_entry(
    conn: Connection, by: str, type_: str, description: str, contact_id: int | None, deal_id: int | None
) -> None:
    """A stage or status entry, added by the person whose change caused it (R88)."""
    stamp = now_iso()
    conn.execute(
        insert(activities).values(
            type=type_,
            description=description,
            occurred_at=stamp,
            contact_id=contact_id,
            deal_id=deal_id,
            follow_up_date=None,
            done=False,
            created_at=stamp,
            updated_at=stamp,
            created_by=by,
            updated_by=by,
        )
    )


def promote_to_customer(conn: Connection, contact_id: int | None, by: str) -> None:
    """R31.4 and R34: a won deal makes its main contact a customer; a status is never lowered."""
    if contact_id is None:
        return
    row = conn.execute(select(contacts.c.status).where(contacts.c.id == contact_id)).first()
    if row is None or STATUS_RANK[row.status] >= STATUS_RANK["customer"]:
        return
    conn.execute(update(contacts).where(contacts.c.id == contact_id).values(status="customer", **changed(by)))
    add_entry(
        conn,
        by,
        "status_change",
        f"Status changed from {STATUS_LABEL[row.status]} to {STATUS_LABEL['customer']}",
        contact_id,
        None,
    )


def change_stage(conn: Connection, deal: dict, new_stage: str, by: str, index: int = 0) -> dict:
    """R31: move a deal to another stage at `index` in its column.

    Sets the stage's usual probability, writes the "Moved from … to …" entry on the deal and its
    main contact, sets the close date to today for Won or Lost, and promotes the contact on Won.
    Returns the values written. `deal` must have been read under the board's lock (`locked_deal`).
    """
    board_lock(conn)
    old_stage = deal["stage"]
    assert new_stage != old_stage
    close_gap(conn, old_stage, deal["position"])
    index = min(index, column_size(conn, new_stage))
    open_slot(conn, new_stage, index)
    values = {
        "stage": new_stage,
        "position": index,
        "probability": STAGE_PROBABILITY[new_stage],
        **changed(by),
    }
    if new_stage in ("won", "lost"):
        values["close_date"] = config.today().isoformat()
    conn.execute(update(deals).where(deals.c.id == deal["id"]).values(**values))
    add_entry(
        conn,
        by,
        "stage_change",
        f"Moved from {STAGE_LABEL[old_stage]} to {STAGE_LABEL[new_stage]}",
        deal["contact_id"],
        deal["id"],
    )
    if new_stage == "won":
        promote_to_customer(conn, deal["contact_id"], by)
    return values


def move_deal(conn: Connection, deal: dict, stage: str, index: int, by: str) -> None:
    """R72: a board drag. Across columns it applies the stage rule; within a column it reorders.

    `deal` must have been read under the board's lock (`locked_deal`).
    """
    board_lock(conn)
    if stage != deal["stage"]:
        change_stage(conn, deal, stage, by, index)
        return
    index = min(index, column_size(conn, stage) - 1)
    if index == deal["position"]:
        return
    close_gap(conn, stage, deal["position"])
    open_slot(conn, stage, index)
    conn.execute(update(deals).where(deals.c.id == deal["id"]).values(position=index, **changed(by)))


# Deletes (R40–R42), each in the request's one transaction.


def organization_impact(conn: Connection, org_id: int) -> dict:
    n_contacts = conn.execute(select(func.count()).where(contacts.c.organization_id == org_id)).scalar_one()
    n_deals = conn.execute(select(func.count()).where(deals.c.organization_id == org_id)).scalar_one()
    return {"contacts": n_contacts, "deals": n_deals}


def delete_organization(conn: Connection, org_id: int) -> None:
    conn.execute(update(contacts).where(contacts.c.organization_id == org_id).values(organization_id=None))
    conn.execute(update(deals).where(deals.c.organization_id == org_id).values(organization_id=None))
    conn.execute(delete(organizations).where(organizations.c.id == org_id))


def contact_impact(conn: Connection, contact_id: int) -> dict:
    only = conn.execute(
        select(func.count()).where(and_(activities.c.contact_id == contact_id, activities.c.deal_id.is_(None)))
    ).scalar_one()
    kept = conn.execute(
        select(func.count()).where(and_(activities.c.contact_id == contact_id, activities.c.deal_id.isnot(None)))
    ).scalar_one()
    n_deals = conn.execute(select(func.count()).where(deals.c.contact_id == contact_id)).scalar_one()
    return {"activities_deleted": only, "activities_kept": kept, "deals_unlinked": n_deals}


def delete_contact(conn: Connection, contact_id: int) -> None:
    conn.execute(delete(activities).where(and_(activities.c.contact_id == contact_id, activities.c.deal_id.is_(None))))
    conn.execute(update(activities).where(activities.c.contact_id == contact_id).values(contact_id=None))
    conn.execute(update(deals).where(deals.c.contact_id == contact_id).values(contact_id=None))
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))


def deal_impact(conn: Connection, deal_id: int) -> dict:
    n = conn.execute(select(func.count()).where(activities.c.deal_id == deal_id)).scalar_one()
    return {"activities": n}


def delete_deal(conn: Connection, deal: dict) -> None:
    """`deal` must have been read under the board's lock (`locked_deal`)."""
    board_lock(conn)
    conn.execute(delete(activities).where(activities.c.deal_id == deal["id"]))
    conn.execute(delete(deals).where(deals.c.id == deal["id"]))
    close_gap(conn, deal["stage"], deal["position"])
