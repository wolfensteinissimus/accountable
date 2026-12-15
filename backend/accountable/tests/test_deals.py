import datetime as dt

from accountable import config


def test_crud(api, client):
    org = api.org()
    c = api.contact(organization_id=org["id"])
    d = api.deal(organization_id=org["id"], contact_id=c["id"], value=48500, close_date="2026-07-01")
    assert (d["stage"], d["probability"], d["expected_value"]) == ("new", 10, 4850)
    assert d["organization_name"] == "Northwind Traders" and d["contact_name"] == "Priya Shah"
    updated = api.put_deal(d, name="Scanners – 40 units", value=50000)
    assert updated["name"] == "Scanners – 40 units" and updated["value"] == 50000
    assert client.delete(f"/api/deals/{d['id']}").status_code == 204
    assert client.get(f"/api/deals/{d['id']}").status_code == 404


def test_validation(client):
    def err(body):
        r = client.post("/api/deals", json={"name": "X", "value": 10, **body})
        assert r.status_code == 422, r.text
        return r.json()["detail"][0]["loc"][-1]

    assert err({"name": ""}) == "name"
    assert err({"value": -1}) == "value"
    assert err({"value": "1.234"}) == "value"
    assert err({"probability": 101}) == "probability"
    assert err({"stage": "maybe"}) == "stage"
    assert err({"contact_id": 999}) == "contact_id"
    assert client.post("/api/deals", json={"name": "X"}).status_code == 422


def test_is_late_only_for_open_deals_past_their_close_date(api):
    config.freeze(dt.date(2026, 6, 15))
    assert api.deal(close_date="2026-06-14")["is_late"] is True
    assert api.deal(close_date="2026-06-15")["is_late"] is False
    assert api.deal(close_date=None)["is_late"] is False
    assert api.deal(close_date="2026-06-14", stage="won")["is_late"] is False


def test_list_has_names(api, client):
    org = api.org()
    api.deal(organization_id=org["id"])
    assert api.ok(client.get("/api/deals"))[0]["organization_name"] == "Northwind Traders"


def test_a_new_deal_goes_to_the_top_of_its_column(api, client):
    first = api.deal(name="First")
    second = api.deal(name="Second")
    assert api.ok(client.get(f"/api/deals/{second['id']}"))["position"] == 0
    assert api.ok(client.get(f"/api/deals/{first['id']}"))["position"] == 1


def test_a_won_deal_closed_without_a_date_closes_today(api):
    assert api.deal(stage="won")["close_date"] == "2026-06-15"


def test_a_billion_dollar_deal(api, client):
    """value_cents is a 64-bit integer: Postgres's ordinary integer stops at about $21 million in cents."""
    d = api.deal(value=1_000_000_000)
    assert api.ok(client.get(f"/api/deals/{d['id']}"))["value"] == 1_000_000_000
    assert api.put_deal(d, value=999_999_999.99)["value"] == 999_999_999.99
