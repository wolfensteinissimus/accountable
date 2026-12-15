import pytest
from sqlalchemy import select

from accountable import db, people

from . import tokens


@pytest.mark.parametrize(
    ("email", "name"),
    [
        ("priya.shah@acme.com", "Priya Shah"),
        ("tom_reed@x.io", "Tom Reed"),
        ("tom-reed@x.io", "Tom Reed"),
        ("priya@acme.com", "priya"),
        ("priya.shah+crm@acme.com", "Priya Shah"),
        ("alex.rivera@example.com", "Alex Rivera"),
        ("mary-jane.o_neil@x.io", "Mary Jane O Neil"),
        ("priya..shah@acme.com", "Priya Shah"),
    ],
)
def test_name_comes_from_the_email(email, name):
    assert people.display_name(email) == name


@pytest.mark.parametrize("email", [None, ""])
def test_no_email_is_sample_data(email):
    assert people.display_name(email) == "Sample data"


@pytest.mark.parametrize(
    ("name", "initials"),
    [("Priya Shah", "PS"), ("priya", "P"), ("Mary Jane O Neil", "MN"), ("Alex Rivera", "AR"), ("", "")],
)
def test_initials_are_the_first_and_last_words(name, initials):
    assert people.initials(name) == initials


def test_the_test_person_matches_the_stand_in():
    name = people.display_name("alex.rivera@example.com")
    assert (name, people.initials(name)) == ("Alex Rivera", "AR")


def _people(engine) -> list[tuple[str, str]]:
    with engine.connect() as conn:
        return [tuple(r) for r in conn.execute(select(db.people.c.id, db.people.c.email).order_by(db.people.c.email))]


def test_me_is_the_person_signed_in(api):
    assert api.ok(api.c.get("/api/me")) == {"name": "Alex Rivera", "email": tokens.ALEX}
    assert api.ok(api.as_person("priya@acme.com").c.get("/api/me")) == {"name": "priya", "email": "priya@acme.com"}


def test_a_person_is_added_on_their_first_request(api, engine):
    assert _people(engine) == []
    api.ok(api.c.get("/api/me"))
    api.ok(api.c.get("/api/me"))
    assert _people(engine) == [(tokens.person_id(tokens.ALEX), tokens.ALEX)]


def test_a_persons_email_is_updated_when_the_tokens_changes(api, engine):
    api.ok(api.c.get("/api/me"))
    renamed = tokens.sign(tokens.claims("alex.r@example.com", sub=tokens.person_id(tokens.ALEX)))
    me = api.ok(api.c.get("/api/me", headers=tokens.bearer(renamed)))
    assert me == {"name": "Alex R", "email": "alex.r@example.com"}
    assert _people(engine) == [(tokens.person_id(tokens.ALEX), "alex.r@example.com")]


def test_someone_refused_is_not_recorded(anon_client, engine):
    assert anon_client.get("/api/me", headers=tokens.bearer(tokens.expired())).status_code == 401
    assert _people(engine) == []
