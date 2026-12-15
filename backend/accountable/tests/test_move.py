"""R72, R74: board moves keep a dense order in every column; moves across columns apply R31."""


def column(client, stage):
    deals = [d for d in client.get("/api/deals").json() if d["stage"] == stage]
    return [d["name"] for d in sorted(deals, key=lambda d: d["position"])], sorted(d["position"] for d in deals)


def move(api, deal, stage, index):
    return api.ok(api.c.post(f"/api/deals/{deal['id']}/move", json={"stage": stage, "index": index}))


def make(api, stage, names):
    # A new deal goes to the top, so create bottom-up to get the order given.
    out = {}
    for n in reversed(names):
        out[n] = api.deal(name=n, stage=stage)
    return out


def test_reorder_within_a_column(api, client, engine):
    d = make(api, "new", ["a", "b", "c", "d"])
    move(api, d["a"], "new", 2)
    assert column(client, "new") == (["b", "c", "a", "d"], [0, 1, 2, 3])
    move(api, d["d"], "new", 0)
    assert column(client, "new") == (["d", "b", "c", "a"], [0, 1, 2, 3])
    assert api.entries(engine, type="stage_change") == []


def test_move_across_columns(api, client):
    d = make(api, "new", ["a", "b", "c"])
    make(api, "proposal", ["x", "y"])
    moved = move(api, d["b"], "proposal", 1)
    assert column(client, "new") == (["a", "c"], [0, 1])
    assert column(client, "proposal") == (["x", "b", "y"], [0, 1, 2])
    assert (moved["stage"], moved["probability"]) == ("proposal", 50)


def test_index_past_the_end_goes_last(api, client):
    d = make(api, "new", ["a", "b"])
    make(api, "qualified", ["x"])
    move(api, d["a"], "qualified", 99)
    assert column(client, "qualified") == (["x", "a"], [0, 1])
    move(api, d["b"], "new", 99)
    assert column(client, "new") == (["b"], [0])


def test_to_an_empty_column(api, client):
    d = make(api, "new", ["a"])
    move(api, d["a"], "lost", 0)
    assert column(client, "lost") == (["a"], [0])
    assert column(client, "new") == ([], [])


def test_dropping_where_it_is_changes_nothing(api, client, engine):
    d = make(api, "new", ["a", "b"])
    before = api.ok(client.get(f"/api/deals/{d['b']['id']}"))
    move(api, d["b"], "new", 1)
    after = api.ok(client.get(f"/api/deals/{d['b']['id']}"))
    assert before == after
    assert api.entries(engine) == []


def test_across_columns_applies_the_stage_rule(api, client, engine):
    c = api.contact(status="qualified")
    d = api.deal(contact_id=c["id"], stage="negotiation", probability=60, close_date="2026-09-01")
    moved = move(api, d, "won", 0)
    assert (moved["probability"], moved["close_date"]) == (100, "2026-06-15")
    assert api.ok(client.get(f"/api/contacts/{c['id']}"))["status"] == "customer"
    descriptions = [e["description"] for e in api.entries(engine)]
    assert descriptions == ["Moved from Negotiation to Won", "Status changed from Qualified to Customer"]


def test_validation(api, client):
    d = api.deal()
    assert client.post(f"/api/deals/{d['id']}/move", json={"stage": "maybe", "index": 0}).status_code == 422
    assert client.post(f"/api/deals/{d['id']}/move", json={"stage": "new", "index": -1}).status_code == 422
    assert client.post("/api/deals/999/move", json={"stage": "new", "index": 0}).status_code == 404


def test_every_change_to_the_order_takes_the_board_lock_first(api, client, engine, monkeypatch):
    """Postgres runs requests side by side, so the lock comes before the deal is even read (pipeline.md)."""
    from sqlalchemy import event

    from accountable import rules
    from accountable.routers import deals as deals_router

    log = []
    monkeypatch.setattr(rules, "board_lock", lambda conn: log.append("LOCK"))
    monkeypatch.setattr(deals_router, "board_lock", lambda conn: log.append("LOCK"))
    event.listen(engine, "before_cursor_execute", lambda conn, cursor, sql, *rest: log.append(sql))

    def first_touch_of_deals_after_lock(request):
        log.clear()
        assert request().is_success
        touches = [s for s in log if s == "LOCK" or " deals" in s]
        assert touches and touches[0] == "LOCK", log

    d = api.deal(name="a")
    first_touch_of_deals_after_lock(lambda: client.post("/api/deals", json={"name": "b", "value": 1}))
    first_touch_of_deals_after_lock(
        lambda: client.post(f"/api/deals/{d['id']}/move", json={"stage": "new", "index": 1})
    )
    body = {k: d[k] for k in ("name", "organization_id", "contact_id", "value", "probability", "close_date")}
    first_touch_of_deals_after_lock(lambda: client.put(f"/api/deals/{d['id']}", json={**body, "stage": "won"}))
    first_touch_of_deals_after_lock(lambda: client.delete(f"/api/deals/{d['id']}"))
