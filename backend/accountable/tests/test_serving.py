"""Serving the built frontend (R100, §9), against a tiny fake build in a temp folder."""

import pytest
from fastapi.testclient import TestClient

from accountable.main import ASSET_CACHE, create_app

from . import tokens

INDEX = "<!doctype html><title>Accountable</title><div id=root></div>"
ASSET = "console.log('app')"
PAGES = ["/", "/deals/12", "/contacts?q=a", "/pipeline", "/organizations/1"]
DATABASE_URL = "postgresql://postgres.ref:never-served@pooler.example.com:5432/postgres"


@pytest.fixture
def dist(tmp_path):
    folder = tmp_path / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text(INDEX)
    (folder / "assets" / "index-a1b2c3.js").write_text(ASSET)
    (folder / "favicon.svg").write_text("<svg/>")
    (tmp_path / "secret.txt").write_text("outside the build")
    return folder


@pytest.fixture
def site(db_file, dist, monkeypatch):
    """The built app, signed out. DATABASE_URL is set but unused, since the tests' ACCOUNTABLE_DB wins."""
    monkeypatch.setenv("DATABASE_URL", DATABASE_URL)
    with TestClient(create_app(dist=dist)) as c:
        yield c


@pytest.fixture
def signed_in(site):
    return TestClient(site.app, headers=tokens.bearer(tokens.valid(tokens.ALEX)))


@pytest.mark.parametrize("address", PAGES)
def test_pages_and_refreshes_get_index_html_uncached(site, address):
    resp = site.get(address)
    assert resp.status_code == 200
    assert resp.text == INDEX
    assert resp.headers["cache-control"] == "no-cache"
    assert resp.headers["content-type"].startswith("text/html")


def test_assets_are_cached_for_a_year(site):
    resp = site.get("/assets/index-a1b2c3.js")
    assert resp.status_code == 200
    assert resp.text == ASSET
    assert resp.headers["cache-control"] == ASSET_CACHE
    assert "max-age=31536000" in ASSET_CACHE


def test_a_missing_asset_is_404_not_the_page(site):
    resp = site.get("/assets/index-old999.js")
    assert resp.status_code == 404
    assert INDEX not in resp.text


def test_a_top_level_built_file_is_served(site):
    resp = site.get("/favicon.svg")
    assert resp.status_code == 200
    assert resp.text == "<svg/>"


def test_nothing_outside_the_build_is_served(site):
    for address in ("/%2e%2e/secret.txt", "/..%2Fsecret.txt", "/assets/%2e%2e/%2e%2e/secret.txt"):
        assert "outside the build" not in site.get(address).text


@pytest.mark.parametrize("method", ["get", "post", "delete"])
def test_an_unknown_api_address_is_401_signed_out_and_404_signed_in(site, signed_in, method):
    signed_out = getattr(site, method)("/api/nothing-here")
    assert signed_out.status_code == 401
    found = getattr(signed_in, method)("/api/nothing-here/12")
    assert found.status_code == 404
    assert INDEX not in signed_out.text + found.text


def test_the_api_still_answers_beside_the_page(signed_in):
    resp = signed_in.get("/api/meta")
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "application/json"


@pytest.mark.parametrize("address", ["/docs", "/redoc", "/openapi.json", "/docs/oauth2-redirect"])
def test_the_api_description_is_not_published(site, signed_in, address):
    for client in (site, signed_in):
        resp = client.get(address)
        assert resp.status_code in (200, 404)
        assert resp.status_code == 404 or resp.text == INDEX
        assert "openapi" not in resp.text.lower()
        assert "swagger" not in resp.text.lower()


def test_database_url_is_never_served(site, signed_in):
    secret = "never-served"
    for address in [*PAGES, "/assets/index-a1b2c3.js", "/favicon.svg", "/api/nothing"]:
        assert secret not in site.get(address).text
    for address in ["/api/meta", "/api/me", "/api/nothing"]:
        assert secret not in signed_in.get(address).text


def test_without_a_build_only_the_api_answers(db_file):
    with TestClient(create_app(dist=None), headers=tokens.bearer(tokens.valid(tokens.ALEX))) as c:
        assert c.get("/").status_code == 404
        assert c.get("/api/meta").status_code == 200
