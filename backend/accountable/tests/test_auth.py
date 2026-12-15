"""Checking tokens (R82, R83, sign-in.md §4): on a small app that uses CurrentPerson, then on
every route of the real app under /api, from the app's own list, so a route added later is covered.
"""

import logging
import re

import pytest
from fastapi import FastAPI
from fastapi.routing import iter_route_contexts
from fastapi.testclient import TestClient
from sqlalchemy import select

from accountable import auth, db
from accountable.main import create_app

from . import tokens


@pytest.fixture
def who(migrated_db):
    app = FastAPI()
    app.state.engine = db.make_engine(db.sqlite_url(migrated_db))

    @app.get("/who")
    def who(me: auth.CurrentPerson) -> dict:
        return {"id": me.id, "email": me.email}

    yield TestClient(app)
    app.state.engine.dispose()


def test_a_valid_token_names_the_person(who):
    resp = who.get("/who", headers=tokens.bearer(tokens.valid(tokens.SAM)))
    assert resp.status_code == 200
    assert resp.json() == {"id": tokens.person_id(tokens.SAM), "email": tokens.SAM}


@pytest.mark.parametrize("kind", tokens.bad_tokens())
def test_a_bad_token_is_refused_with_no_data(who, kind):
    resp = who.get("/who", headers=tokens.bearer(tokens.bad_tokens()[kind]))
    assert resp.status_code == 401
    assert resp.json() == {"detail": "Sign in to continue."}
    assert resp.headers["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize("header", [None, "", "Bearer", "Bearer  ", "Basic abc", "Token x"])
def test_no_bearer_token_is_refused(who, header):
    resp = who.get("/who", headers={} if header is None else {"Authorization": header})
    assert resp.status_code == 401


def test_keys_that_cant_be_fetched_give_503(who, keys):
    keys.failing = True
    assert who.get("/who", headers=tokens.bearer(tokens.valid())).status_code == 503


def test_keys_are_fetched_once_and_kept(who, keys):
    for _ in range(3):
        assert who.get("/who", headers=tokens.bearer(tokens.valid())).status_code == 200
    assert keys.fetches == 1


def test_an_unknown_key_refetches_once_a_minute_at_most(who, keys):
    assert who.get("/who", headers=tokens.bearer(tokens.valid())).status_code == 200
    assert who.get("/who", headers=tokens.bearer(tokens.unknown_kid())).status_code == 401
    assert keys.fetches == 2
    assert who.get("/who", headers=tokens.bearer(tokens.unknown_kid())).status_code == 401
    assert keys.fetches == 2


def test_the_refetch_cooldown_is_a_minute():
    assert auth.REFETCH_COOLDOWN == 60
    assert auth.keys().cooldown_duration == 60


def test_the_real_key_source_reads_supabases_address():
    auth.use_keys(None)
    assert auth.keys().uri == "http://127.0.0.1:9/auth/v1/.well-known/jwks.json"


def test_the_client_signs_in_as_alex_and_anon_client_doesnt(client, anon_client):
    token = client.headers["Authorization"].removeprefix("Bearer ")
    assert auth.person_from_token(token) == auth.Person(tokens.person_id(tokens.ALEX), tokens.ALEX)
    assert "Authorization" not in anon_client.headers


def test_as_person_signs_in_as_someone_else(api):
    token = api.as_person(tokens.SAM).c.headers["Authorization"].removeprefix("Bearer ")
    assert auth.person_from_token(token).email == tokens.SAM


@pytest.mark.parametrize("changes", [{"email": "not-an-email"}, {"sub": ""}, {"sub": 42}])
def test_a_token_without_a_usable_person_is_refused(who, changes):
    token = tokens.sign(tokens.claims(**changes))
    assert who.get("/who", headers=tokens.bearer(token)).status_code == 401


# The real app's routes


def _api_routes() -> list[tuple[str, str]]:
    """Every method and address under /api, with each path parameter filled in as 1."""
    found = []
    # iter_route_contexts also reaches the routes of included routers, which app.routes only wraps.
    for route in iter_route_contexts(create_app().routes):
        if route.path and route.path.startswith("/api") and route.methods:
            path = re.sub(r"{[^}]+}", "1", route.path)
            found += [(method, path) for method in sorted(route.methods - {"HEAD"})]
    return found


API_ROUTES = _api_routes()


def test_the_walk_finds_the_routes():
    assert ("GET", "/api/meta") in API_ROUTES
    assert ("GET", "/api/me") in API_ROUTES
    assert len(API_ROUTES) > 20


@pytest.mark.parametrize(("method", "path"), API_ROUTES)
def test_every_route_refuses_a_missing_or_bad_token(anon_client, method, path):
    for kind, token in {"no token": None, **tokens.bad_tokens()}.items():
        headers = {} if token is None else tokens.bearer(token)
        resp = anon_client.request(method, path, headers=headers)
        assert resp.status_code == 401, f"{method} {path} with {kind}: {resp.status_code} {resp.text}"
        assert resp.json() == {"detail": "Sign in to continue."}, f"{method} {path} with {kind}"


@pytest.mark.parametrize(("method", "path"), API_ROUTES)
def test_every_route_accepts_a_valid_token(client, method, path):
    # On an empty database a route may answer 404 or 422; what matters is that it got past sign-in.
    resp = client.request(method, path, json={})
    assert resp.status_code not in (401, 403, 503), f"{method} {path}: {resp.status_code} {resp.text}"


def test_who_is_recorded_comes_only_from_the_token(api, engine):
    spoof = {"created_by": tokens.person_id(tokens.SAM), "updated_by": "x", "person": tokens.SAM, "user_id": "x"}
    resp = api.c.post(
        "/api/organizations",
        json={"name": "Northwind Traders", **spoof},
        params=spoof,
        headers={"X-User-Id": "x", "X-Forwarded-User": tokens.SAM},
    )
    org = api.ok(resp, 201)
    with engine.connect() as conn:
        row = conn.execute(select(db.organizations).where(db.organizations.c.id == org["id"])).one()
    alex = tokens.person_id(tokens.ALEX)
    assert (row.created_by, row.updated_by) == (alex, alex)
    assert org["created_by"] == org["updated_by"] == "Alex Rivera"


def test_neither_the_token_nor_the_database_address_reaches_the_logs(client, anon_client, monkeypatch, caplog):
    secret_url = "postgresql://postgres.abc:a-secret-password@aws-0-eu-west-2.pooler.supabase.com:5432/postgres"
    monkeypatch.setenv("DATABASE_URL", secret_url)
    good, bad = tokens.valid(), tokens.wrong_key()
    with caplog.at_level(logging.DEBUG):
        client.get("/api/meta", headers=tokens.bearer(good))
        anon_client.get("/api/deals", headers=tokens.bearer(bad))
        anon_client.get("/api/deals", headers={"Authorization": "Bearer not-a-token"})
        keys_down = tokens.MemoryKeys()
        keys_down.failing = True
        auth.use_keys(keys_down)
        anon_client.get("/api/deals", headers=tokens.bearer(good))
    text = caplog.text
    for secret in (good, bad, "not-a-token", "a-secret-password", secret_url):
        assert secret not in text
