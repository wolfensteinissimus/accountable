def test_crud(api, client):
    org = api.org(website="northwind.com", industry="Retail", notes="Key account")
    assert org["website"] == "https://northwind.com"
    assert api.ok(client.get(f"/api/organizations/{org['id']}"))["name"] == "Northwind Traders"
    updated = api.ok(client.put(f"/api/organizations/{org['id']}", json={"name": "Northwind Ltd", "website": ""}))
    assert updated["name"] == "Northwind Ltd" and updated["website"] is None
    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404


def test_name_is_required(client):
    resp = client.post("/api/organizations", json={"name": "   "})
    assert resp.status_code == 422
    assert resp.json()["detail"][0]["loc"] == ["body", "name"]


def test_bad_website(client):
    resp = client.post("/api/organizations", json={"name": "A", "website": "not a site"})
    assert resp.status_code == 422
    assert resp.json()["detail"][0]["loc"] == ["body", "website"]


def test_missing_is_404(client):
    assert client.get("/api/organizations/999").status_code == 404
    assert client.put("/api/organizations/999", json={"name": "x"}).status_code == 404
    assert client.delete("/api/organizations/999").status_code == 404


def test_list_figures(api, client):
    org = api.org()
    api.contact(organization_id=org["id"])
    api.deal(organization_id=org["id"], value=1000)
    api.deal(organization_id=org["id"], value=500, stage="won")
    row = api.ok(client.get("/api/organizations"))[0]
    assert (row["contact_count"], row["deal_count"], row["open_value"]) == (1, 2, 1000)


def test_detail_has_contacts_and_deals(api, client):
    org = api.org()
    api.contact(organization_id=org["id"])
    api.deal(organization_id=org["id"])
    detail = api.ok(client.get(f"/api/organizations/{org['id']}"))
    assert len(detail["contacts"]) == 1 and len(detail["deals"]) == 1


def test_listed_by_name_ignoring_case(api, client):
    """Spec §3: put in order in Python, so SQLite and Postgres agree."""
    for name in ("delta Partners", "Élan Freight", "acme", "Beta Labs", "ACME"):
        api.org(name=name)
    names = [o["name"] for o in api.ok(client.get("/api/organizations"))]
    assert names == ["acme", "ACME", "Beta Labs", "delta Partners", "Élan Freight"]
