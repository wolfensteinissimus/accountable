import datetime as dt

from fastapi import APIRouter, HTTPException
from sqlalchemy import Connection, delete, insert, update

from .. import config, repo, rules
from ..auth import CurrentPerson
from ..db import Conn, activities
from ..schemas import ActivityIn, DoneIn

router = APIRouter(prefix="/activities", tags=["activities"])


def _local(moment: dt.datetime | None) -> str:
    if moment is None:
        return config.now().isoformat()
    if moment.tzinfo is not None:
        moment = moment.astimezone().replace(tzinfo=None)
    return moment.replace(microsecond=0).isoformat()


def _links(conn: Connection, body: ActivityIn) -> tuple[int | None, int | None]:
    """R51: logged from a deal, an activity is also linked to the deal's main contact."""
    contact_id, deal_id = body.contact_id, body.deal_id
    if contact_id is None and deal_id is None:
        raise repo.field_error("contact_id", "Link the activity to a contact or a deal")
    if deal_id is not None:
        deal = repo.deal_row(conn, deal_id)
        if contact_id is None:
            contact_id = deal["contact_id"]
    if contact_id is not None and repo.contact_row(conn, contact_id) is None:
        raise repo.field_error("contact_id", "Contact not found")
    return contact_id, deal_id


def _user_entry(conn: Connection, activity_id: int) -> dict:
    a = repo.get_activity(conn, activity_id)
    if a["system"]:
        raise HTTPException(status_code=409, detail="Stage and status entries can't be changed on their own")
    return a


@router.post("", status_code=201)
def create_activity(body: ActivityIn, conn: Conn, me: CurrentPerson) -> dict:
    contact_id, deal_id = _links(conn, body)
    new_id = conn.execute(
        insert(activities)
        .values(
            type=body.type,
            description=body.description,
            occurred_at=_local(body.occurred_at),
            contact_id=contact_id,
            deal_id=deal_id,
            follow_up_date=body.follow_up_date.isoformat() if body.follow_up_date else None,
            done=body.done,
            **rules.stamps(me.id),
        )
        .returning(activities.c.id)
    ).scalar_one()
    return repo.get_activity(conn, new_id)


@router.put("/{activity_id}")
def update_activity(activity_id: int, body: ActivityIn, conn: Conn, me: CurrentPerson) -> dict:
    """Edits the entry's own fields; its links stay as they were."""
    _user_entry(conn, activity_id)
    conn.execute(
        update(activities)
        .where(activities.c.id == activity_id)
        .values(
            type=body.type,
            description=body.description,
            occurred_at=_local(body.occurred_at),
            follow_up_date=body.follow_up_date.isoformat() if body.follow_up_date else None,
            done=body.done,
            **rules.changed(me.id),
        )
    )
    return repo.get_activity(conn, activity_id)


@router.patch("/{activity_id}/done")
def set_done(activity_id: int, body: DoneIn, conn: Conn, me: CurrentPerson) -> dict:
    _user_entry(conn, activity_id)
    conn.execute(
        update(activities).where(activities.c.id == activity_id).values(done=body.done, **rules.changed(me.id))
    )
    return repo.get_activity(conn, activity_id)


@router.delete("/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn, me: CurrentPerson) -> None:
    _user_entry(conn, activity_id)
    conn.execute(delete(activities).where(activities.c.id == activity_id))
