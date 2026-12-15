"""The top bar's search (search.md R90–R93, §4)."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from accountable.routers import search as search_router

from . import tokens

EMPTY = {"items": [], "more": False}


@pytest.fixture
def app(client):
    """The app with the search route.

    Until main.py includes the router (Part 1), a stand-in app serves it on the same database.
    """
    if any(getattr(route, "path", None) == "/api/search" for route in client.app.routes):
        return client.app
    stand_in = FastAPI()
    stand_in.state.engine = client.app.state.engine
    stand_in.include_router(search_router.router, prefix="/api")
    return stand_in


@pytest.fixture
def find(app):
    signed_in = TestClient(app, headers=tokens.bearer(tokens.valid(tokens.ALEX)))

    def run(text):
        resp = signed_in.get("/api/search", params={"q": text})
        assert resp.status_code == 200, resp.text
        return resp.json()

    return run


def names(group):
    return [item["name"] for item in group["items"]]


def test_finds_any_part_of_a_name_in_any_case(api, find):
    acme = api.org(name="Acme Ltd")
    api.org(name="The ACME group")
    api.org(name="Northwind")
    api.contact(name="Wile Coyote", organization_id=acme["id"])
    api.deal(name="Acme renewal", organization_id=acme["id"])
    api.contact(name="Priya Shah")
    api.deal(name="Scanners")

    found = find("acme")

    assert names(found["organizations"]) == ["Acme Ltd", "The ACME group"]
    assert found["contacts"] == EMPTY  # the contact's name doesn't contain it
    assert names(found["deals"]) == ["Acme renewal"]
    assert names(find("coyote")["contacts"]) == ["Wile Coyote"]


def test_ignores_case_with_accents(api, find):
    api.org(name="élan vital")
    api.contact(name="Zoë Élan")

    found = find("ÉLAN")

    assert names(found["organizations"]) == ["élan vital"]
    assert names(found["contacts"]) == ["Zoë Élan"]
    assert names(find("zoË")["contacts"]) == ["Zoë Élan"]


def test_trims_the_text(api, find):
    api.org(name="Acme Ltd")
    api.org(name="The ACME group")

    assert find(" acme ") == find("acme")
    assert names(find("\tacme  ")["organizations"]) == ["Acme Ltd", "The ACME group"]


def test_percent_and_underscore_match_only_themselves(api, find):
    api.org(name="100% Juice")
    api.org(name="Pure Juice Co")
    api.org(name="snake_case Ltd")
    api.org(name="snakeXcase Ltd")

    assert names(find("0% J")["organizations"]) == ["100% Juice"]
    assert find("%%")["organizations"] == EMPTY
    assert names(find("e_c")["organizations"]) == ["snake_case Ltd"]
    assert find("__")["organizations"] == EMPTY


def test_names_starting_with_the_text_come_first_then_alphabetical(api, find):
    for name in ["Zeta Bank", "beta Labs", "Alphabet", "the bank", "Bank of Mars", "bank of Earth"]:
        api.org(name=name)

    # "bank" starts "bank of Earth" and "Bank of Mars"; "Zeta Bank" and "the bank" contain it.
    assert names(find("bank")["organizations"]) == ["bank of Earth", "Bank of Mars", "the bank", "Zeta Bank"]
    # Ties on the casefolded name go by id.
    first = api.org(name="Same Name")
    second = api.org(name="same name")
    assert [i["id"] for i in find("same")["organizations"]["items"]] == [first["id"], second["id"]]


def test_at_most_five_per_group_with_more(api, find):
    for i in range(6):
        api.contact(name=f"Kim {i}")
    for i in range(5):
        api.deal(name=f"Kim deal {i}")

    found = find("kim")

    assert names(found["contacts"]) == [f"Kim {i}" for i in range(5)]
    assert found["contacts"]["more"] is True
    assert len(found["deals"]["items"]) == 5
    assert found["deals"]["more"] is False
    assert found["organizations"] == EMPTY


@pytest.mark.parametrize("text", ["a", "  ", " a ", ""])
def test_under_two_characters_gives_empty_groups(api, find, text):
    api.org(name="a a")

    assert find(text) == {"organizations": EMPTY, "contacts": EMPTY, "deals": EMPTY}


def test_missing_q_gives_empty_groups(app, api):
    api.org(name="Acme")
    signed_in = TestClient(app, headers=tokens.bearer(tokens.valid(tokens.ALEX)))

    resp = signed_in.get("/api/search")

    assert resp.status_code == 200
    assert resp.json() == {"organizations": EMPTY, "contacts": EMPTY, "deals": EMPTY}


def test_item_fields(api, find):
    acme = api.org(name="Acme Ltd", industry="Logistics")
    api.org(name="Acme Bare")
    api.contact(name="Acme Contact", organization_id=acme["id"])
    api.contact(name="Acme Loner")
    api.deal(name="Acme Deal", organization_id=acme["id"], stage="won")
    api.deal(name="Acme Lone Deal")

    found = find("acme")

    assert found["organizations"]["items"] == [
        {"id": found["organizations"]["items"][0]["id"], "name": "Acme Bare", "industry": None},
        {"id": acme["id"], "name": "Acme Ltd", "industry": "Logistics"},
    ]
    contacts = found["contacts"]["items"]
    assert [{k: c[k] for k in ("name", "organization_name")} for c in contacts] == [
        {"name": "Acme Contact", "organization_name": "Acme Ltd"},
        {"name": "Acme Loner", "organization_name": None},
    ]
    assert all(set(c) == {"id", "name", "organization_name"} for c in contacts)
    deals = found["deals"]["items"]
    assert [{k: d[k] for k in ("name", "organization_name", "stage")} for d in deals] == [
        {"name": "Acme Deal", "organization_name": "Acme Ltd", "stage": "won"},
        {"name": "Acme Lone Deal", "organization_name": None, "stage": "new"},
    ]
    assert all(set(d) == {"id", "name", "organization_name", "stage"} for d in deals)


def test_needs_a_token(app):
    assert TestClient(app).get("/api/search", params={"q": "acme"}).status_code == 401
