"""R88: each record and activity records who added it and who last changed it, as names ready to show."""

from sqlalchemy import insert, select

from accountable import db

from . import tokens
from .conftest import log

ALEX, SAM = "Alex Rivera", "Sam Okafor"


def who(record):
    return record["created_by"], record["updated_by"]


def stored(engine, table, record_id):
    """The ids stored in the row itself, not the names the API shows."""
    with engine.connect() as conn:
        r = conn.execute(select(table.c.created_by, table.c.updated_by).where(table.c.id == record_id)).one()
    return tuple(r)


def test_adding_each_kind_of_record_sets_both_to_the_person(api, engine):
    org = api.org()
    contact = api.contact(organization_id=org["id"])
    deal = api.deal(organization_id=org["id"], contact_id=contact["id"])
    activity = log(api, deal_id=deal["id"])
    for record in (org, contact, deal, activity):
        assert who(record) == (ALEX, ALEX)
    alex = tokens.person_id(tokens.ALEX)
    for table, record in ((db.organizations, org), (db.contacts, contact), (db.deals, deal), (db.activities, activity)):
        assert stored(engine, table, record["id"]) == (alex, alex)


def test_editing_as_someone_else_sets_updated_by_only(api, client):
    sam = api.as_person(tokens.SAM)
    org = api.org()
    contact = api.contact()
    deal = api.deal()
    activity = log(api, contact_id=contact["id"])

    edited = [
        sam.ok(sam.c.put(f"/api/organizations/{org['id']}", json={"name": "Renamed"})),
        sam.ok(sam.c.put(f"/api/contacts/{contact['id']}", json={"name": "Renamed"})),
        sam.put_deal(deal, name="Renamed"),
        sam.ok(sam.c.put(f"/api/activities/{activity['id']}", json={"type": "note", "description": "Renamed"})),
    ]
    for record in edited:
        assert who(record) == (ALEX, SAM)

    done = api.ok(client.patch(f"/api/activities/{activity['id']}/done", json={"done": True}))
    assert who(done) == (ALEX, ALEX)


def test_a_stage_change_records_the_person_who_made_it(api, client, engine):
    contact = api.contact(status="qualified")
    deal = api.deal(contact_id=contact["id"], stage="negotiation")
    sam = api.as_person(tokens.SAM)
    won = sam.put_deal(deal, stage="won")
    assert who(won) == (ALEX, SAM)

    entries = api.ok(client.get(f"/api/contacts/{contact['id']}/timeline"))
    assert [(e["type"], e["created_by"], e["updated_by"]) for e in entries] == [
        ("status_change", SAM, SAM),
        ("stage_change", SAM, SAM),
    ]
    assert who(api.ok(client.get(f"/api/contacts/{contact['id']}"))) == (ALEX, SAM)
    sam_id = tokens.person_id(tokens.SAM)
    assert {(e["created_by"], e["updated_by"]) for e in api.entries(engine)} == {(sam_id, sam_id)}


def test_moving_a_deal_on_the_board_records_the_mover(api):
    first = api.deal(name="First")
    api.deal(name="Second")
    sam = api.as_person(tokens.SAM)
    moved = sam.ok(sam.c.post(f"/api/deals/{first['id']}/move", json={"stage": "new", "index": 0}))
    assert who(moved) == (ALEX, SAM)
    across = sam.ok(sam.c.post(f"/api/deals/{first['id']}/move", json={"stage": "qualified", "index": 0}))
    assert who(across) == (ALEX, SAM)


def test_sample_data_shows_sample_data(api, client, engine):
    stamp = "2026-06-01T10:00:00"
    with engine.begin() as conn:
        org_id = conn.execute(
            insert(db.organizations)
            .values(name="Sample Ltd", created_at=stamp, updated_at=stamp)
            .returning(db.organizations.c.id)
        ).scalar_one()
    activity_id = api.activity(engine, deal_id=api.deal()["id"])

    assert who(api.ok(client.get(f"/api/organizations/{org_id}"))) == ("Sample data", "Sample data")
    [org] = [o for o in api.ok(client.get("/api/organizations")) if o["id"] == org_id]
    assert who(org) == ("Sample data", "Sample data")
    recent = api.ok(client.get("/api/dashboard"))["recent"]
    assert [who(a) for a in recent if a["id"] == activity_id] == [("Sample data", "Sample data")]


def test_someone_removed_from_supabase_keeps_their_name(api, client):
    """Nothing is ever removed from `people`, so a record keeps its name after its author can't sign in."""
    sam = api.as_person(tokens.SAM)
    deal = sam.deal(name="Sam's deal")
    # Sam's account is gone; only Alex makes requests from now on.
    assert who(api.ok(client.get(f"/api/deals/{deal['id']}"))) == (SAM, SAM)
    [listed] = [d for d in api.ok(client.get("/api/deals")) if d["id"] == deal["id"]]
    assert who(listed) == (SAM, SAM)


def test_names_are_in_every_list(api, client):
    org = api.org()
    contact = api.contact(organization_id=org["id"])
    deal = api.deal(organization_id=org["id"], contact_id=contact["id"])
    log(api, deal_id=deal["id"])  # also on the deal's contact (R51), so on every timeline
    lists = [
        api.ok(client.get("/api/organizations")),
        api.ok(client.get("/api/contacts")),
        api.ok(client.get("/api/deals")),
        api.ok(client.get(f"/api/organizations/{org['id']}"))["contacts"],
        api.ok(client.get(f"/api/organizations/{org['id']}"))["deals"],
        api.ok(client.get(f"/api/contacts/{contact['id']}"))["deals"],
        api.ok(client.get(f"/api/deals/{deal['id']}/timeline")),
        api.ok(client.get(f"/api/contacts/{contact['id']}/timeline")),
        api.ok(client.get(f"/api/organizations/{org['id']}/timeline")),
        api.ok(client.get("/api/dashboard"))["recent"],
    ]
    for items in lists:
        assert items and all(who(i) == (ALEX, ALEX) for i in items)


def test_on_insert_updated_matches_created_and_names_are_never_empty(api, engine):
    """The pages show "Last changed by" only when updated_at > created_at, so an insert sets them equal."""
    org = api.org()
    contact = api.contact()
    deal = api.deal(contact_id=contact["id"], stage="won")  # also promotes the contact (an update)
    activity = log(api, deal_id=deal["id"])
    for record in (org, deal):
        assert record["created_at"] == record["updated_at"]
    for table, record in ((db.organizations, org), (db.deals, deal), (db.activities, activity)):
        with engine.connect() as conn:
            r = conn.execute(select(table.c.created_at, table.c.updated_at).where(table.c.id == record["id"])).one()
        assert r.created_at == r.updated_at
    api.activity(engine, contact_id=contact["id"])  # sample-style, nobody on it
    for items in (
        api.ok(api.c.get("/api/organizations")),
        api.ok(api.c.get(f"/api/contacts/{contact['id']}/timeline")),
    ):
        for item in items:
            assert isinstance(item["created_by"], str) and isinstance(item["updated_by"], str)
