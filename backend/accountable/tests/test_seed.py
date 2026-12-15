import datetime as dt
import os
import subprocess
import sys
from collections import Counter, defaultdict
from typing import Any

import pytest
from sqlalchemy import select

from accountable import db, migrations
from accountable.constants import STAGE_IDS, STAGE_LABEL, STAGE_PROBABILITY
from accountable.seed import seed

TODAY = dt.date(2026, 6, 15)


def migrated(path):
    engine = db.make_engine(db.sqlite_url(path))
    with engine.begin() as conn:
        migrations.upgrade(conn)
    return engine


@pytest.fixture
def data(tmp_path):
    engine = migrated(tmp_path / "seed.db")
    with engine.begin() as conn:
        counts = seed(conn, TODAY)
    with engine.connect() as conn:
        out: dict[str, Any] = {
            name: [r._asdict() for r in conn.execute(select(t))]
            for name, t in [
                ("orgs", db.organizations),
                ("contacts", db.contacts),
                ("deals", db.deals),
                ("activities", db.activities),
            ]
        }
    out["counts"] = counts
    engine.dispose()
    return out


def near(value, target, tolerance=0.1):
    return abs(value - target) <= target * tolerance


def test_counts(data):
    assert near(len(data["orgs"]), 50)
    assert near(len(data["contacts"]), 150)
    assert near(len(data["deals"]), 100)
    user = [a for a in data["activities"] if a["type"] in ("note", "call", "email")]
    assert near(len(user), 400)
    assert data["counts"]["activities"] == len(user)


def test_industries_and_organizations(data):
    assert len({o["industry"] for o in data["orgs"]}) >= 8
    assert all(o["website"].startswith("https://") for o in data["orgs"])
    assert len({o["name"] for o in data["orgs"]}) == len(data["orgs"])


def test_status_mix(data):
    statuses = Counter(c["status"] for c in data["contacts"])
    n = len(data["contacts"])
    assert near(statuses["lead"] / n, 0.5, 0.15)
    assert near(statuses["qualified"] / n, 0.25, 0.2)
    assert near(statuses["customer"] / n, 0.25, 0.2)
    assert any(c["organization_id"] is None for c in data["contacts"])


def test_deal_mix(data):
    stages = Counter(d["stage"] for d in data["deals"])
    open_deals = [d for d in data["deals"] if d["stage"] in ("new", "qualified", "proposal", "negotiation")]
    assert near(len(open_deals), 35)
    assert near(stages["won"], 40)
    assert near(stages["lost"], 25)
    late = [d for d in open_deals if d["close_date"] < TODAY.isoformat()]
    assert 5 <= len(late) <= 8
    year_ago = (TODAY - dt.timedelta(days=366)).isoformat()
    for d in data["deals"]:
        if d["stage"] in ("won", "lost"):
            assert year_ago <= d["close_date"] < TODAY.isoformat()
        assert 200_000 <= d["value_cents"] <= 25_000_000


def test_every_one_of_the_last_12_months_has_a_win(data):
    months = {d["close_date"][:7] for d in data["deals"] if d["stage"] == "won"}
    assert len(months) == 12


def test_won_deals_contacts_are_customers(data):
    contacts = {c["id"]: c for c in data["contacts"]}
    for d in data["deals"]:
        if d["stage"] == "won" and d["contact_id"]:
            assert contacts[d["contact_id"]]["status"] == "customer"


def test_some_hand_set_probabilities(data):
    hand_set = [d for d in data["deals"] if d["probability"] != STAGE_PROBABILITY[d["stage"]]]
    assert 2 <= len(hand_set) <= 8


def test_stage_entries_match_each_deals_stage(data):
    entries = defaultdict(list)
    for a in sorted(data["activities"], key=lambda a: a["occurred_at"]):
        if a["type"] == "stage_change":
            entries[a["deal_id"]].append(a)
    for d in data["deals"]:
        if d["stage"] == "new":
            assert not entries[d["id"]]
        else:
            last = entries[d["id"]][-1]
            assert last["description"].endswith(f"to {STAGE_LABEL[d['stage']]}")
            assert last["contact_id"] == d["contact_id"]


def test_follow_ups(data):
    today = TODAY.isoformat()
    week = (TODAY + dt.timedelta(days=7)).isoformat()
    tasks = [a for a in data["activities"] if a["follow_up_date"] and not a["done"]]
    overdue = [a for a in tasks if a["follow_up_date"] < today]
    upcoming = [a for a in tasks if today <= a["follow_up_date"] <= week]
    assert 8 <= len(overdue) <= 12
    assert 8 <= len(upcoming) <= 12
    assert sum(1 for a in data["activities"] if a["done"]) >= 30


def test_nothing_happens_in_the_future(data):
    assert max(a["occurred_at"] for a in data["activities"]) < TODAY.isoformat()


def test_board_positions_are_dense(data):
    by_stage = defaultdict(list)
    for d in data["deals"]:
        by_stage[d["stage"]].append(d["position"])
    for stage in STAGE_IDS:
        assert sorted(by_stage[stage]) == list(range(len(by_stage[stage])))


def test_the_same_every_time(data, tmp_path):
    engine = migrated(tmp_path / "again.db")
    with engine.begin() as conn:
        seed(conn, TODAY)
    with engine.connect() as conn:
        names = [r.name for r in conn.execute(select(db.contacts.c.name))]
    assert names == [c["name"] for c in data["contacts"]]


def test_seed_command_prints_its_summary(tmp_path):
    env = {**os.environ, "ACCOUNTABLE_DB": str(tmp_path / "cli.db")}
    out = subprocess.run(
        [sys.executable, "-m", "accountable.seed"], env=env, capture_output=True, text=True, check=True
    )
    assert out.stdout.startswith("Loaded 50 organizations, 150 contacts, 100 deals, 400 activities")


def test_nobody_added_the_sample_data(data):
    """R88: sample rows have no created_by or updated_by, which shows as "Sample data"."""
    for name in ("orgs", "contacts", "deals", "activities"):
        assert {(r["created_by"], r["updated_by"]) for r in data[name]} == {(None, None)}
