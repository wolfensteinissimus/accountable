def test_crud(api, client):
    org = api.org()
    c = api.contact(email="priya@northwind.com", phone="+1 555", job_title="Buyer", organization_id=org["id"])
    assert c["status"] == "lead" and c["organization_name"] == "Northwind Traders"
    body = {**c, "status": "qualified", "email": ""}
    updated = api.ok(client.put(f"/api/contacts/{c['id']}", json=body))
    assert updated["status"] == "qualified" and updated["email"] is None
    assert client.delete(f"/api/contacts/{c['id']}").status_code == 204
    assert client.get(f"/api/contacts/{c['id']}").status_code == 404


def test_validation(client):
    assert client.post("/api/contacts", json={"name": ""}).status_code == 422
    bad_email = client.post("/api/contacts", json={"name": "A", "email": "nope"})
    assert bad_email.status_code == 422 and bad_email.json()["detail"][0]["loc"] == ["body", "email"]
    assert client.post("/api/contacts", json={"name": "A", "status": "vip"}).status_code == 422
    missing_org = client.post("/api/contacts", json={"name": "A", "organization_id": 999})
    assert missing_org.status_code == 422 and missing_org.json()["detail"][0]["loc"] == ["body", "organization_id"]


def test_status_filter_and_counts(api, client):
    api.contact(name="A")
    api.contact(name="B", status="customer")
    api.contact(name="C", status="customer")
    assert [c["name"] for c in api.ok(client.get("/api/contacts?status=customer"))] == ["B", "C"]
    assert api.ok(client.get("/api/contacts/status-counts")) == {"lead": 1, "qualified": 0, "customer": 2}


def test_detail_has_their_deals(api, client):
    c = api.contact()
    api.deal(contact_id=c["id"])
    assert len(api.ok(client.get(f"/api/contacts/{c['id']}"))["deals"]) == 1


def test_listed_by_name_ignoring_case(api, client):
    """Spec §3: put in order in Python, so SQLite and Postgres agree; also on an organization's page."""
    org = api.org()
    for name in ("zoe Park", "Ana Ruiz", "ben Ito", "Ben Adler"):
        api.contact(name=name, organization_id=org["id"])
    expected = ["Ana Ruiz", "Ben Adler", "ben Ito", "zoe Park"]
    assert [c["name"] for c in api.ok(client.get("/api/contacts"))] == expected
    assert [c["name"] for c in api.ok(client.get(f"/api/organizations/{org['id']}"))["contacts"]] == expected
