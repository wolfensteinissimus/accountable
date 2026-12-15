"""Review finding 7: the API answers only requests addressed to this computer (DNS rebinding),
or on Render to the service's own host name (§9)."""

from fastapi.testclient import TestClient

from accountable.main import create_app

from . import tokens


def test_local_hosts_are_allowed(client):
    for host in ("127.0.0.1:8000", "localhost:5173", "127.0.0.1"):
        assert client.get("/api/meta", headers={"Host": host}).status_code == 200


def test_other_hosts_are_refused(client):
    assert client.get("/api/meta", headers={"Host": "attacker.example"}).status_code == 400
    assert client.get("/api/deals", headers={"Host": "rebind.attacker.example:8000"}).status_code == 400


RENDER_HOST = "accountable-x1y2.onrender.com"


def _app_client(monkeypatch, render_host):
    """A signed-in client on an app made with RENDER_EXTERNAL_HOSTNAME set or not."""
    if render_host:
        monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", render_host)
    else:
        monkeypatch.delenv("RENDER_EXTERNAL_HOSTNAME", raising=False)
    return TestClient(create_app(dist=None), headers=tokens.bearer(tokens.valid(tokens.ALEX)))


def test_the_render_host_is_allowed_when_render_names_it(db_file, monkeypatch):
    with _app_client(monkeypatch, RENDER_HOST) as c:
        assert c.get("/api/meta", headers={"Host": RENDER_HOST}).status_code == 200
        assert c.get("/api/meta", headers={"Host": "127.0.0.1:8000"}).status_code == 200
        assert c.get("/api/meta", headers={"Host": "other-app.onrender.com"}).status_code == 400


def test_the_render_host_is_refused_when_not_on_render(db_file, monkeypatch):
    with _app_client(monkeypatch, None) as c:
        assert c.get("/api/meta", headers={"Host": RENDER_HOST}).status_code == 400
