"""R4: `npm run seed` puts back exactly the sample data on SQLite, and refuses on Postgres without its flag."""

import pytest
from sqlalchemy import select

from accountable import db, seed
from accountable.db import activities, contacts, deals, organizations


def dump(path) -> dict:
    engine = db.make_engine(db.sqlite_url(path))
    with engine.connect() as conn:
        out = {
            t.name: [tuple(r) for r in conn.execute(select(t).order_by(t.c.id))]
            for t in (organizations, contacts, deals, activities)
        }
    engine.dispose()
    return out


def test_seed_command_restores_the_sample_data(db_file, capsys):
    seed.main([])
    first = dump(db_file)
    assert "Loaded 50 organizations, 150 contacts, 100 deals, 400 activities" in capsys.readouterr().out

    engine = db.make_engine(db.sqlite_url(db_file))
    with engine.begin() as conn:
        conn.execute(organizations.update().values(name="Changed"))
        conn.execute(deals.delete().where(deals.c.stage == "won"))
        conn.execute(activities.delete())
        conn.execute(
            contacts.insert().values(
                name="Extra person", status="lead", created_at="2026-06-15T12:00:00", updated_at="2026-06-15T12:00:00"
            )
        )
    engine.dispose()
    assert dump(db_file) != first

    seed.main([])
    assert dump(db_file) == first


TEAM_DB = "postgresql://postgres.abc:s3cret-pw@aws-0-eu.pooler.supabase.com:5432/postgres"


@pytest.fixture
def on_postgres(monkeypatch):
    """DATABASE_URL names Postgres, and making an engine fails the test unless the test says otherwise."""
    monkeypatch.delenv("ACCOUNTABLE_DB", raising=False)
    monkeypatch.setenv("DATABASE_URL", TEAM_DB)
    calls = []

    def never(url):
        calls.append(url)
        raise AssertionError("seed connected to the database")

    monkeypatch.setattr(db, "make_engine", never)
    return calls


def test_refuses_on_postgres_without_the_flag_and_never_connects(on_postgres, capsys):
    with pytest.raises(SystemExit) as exit_:
        seed.main([])
    assert exit_.value.code == 1
    out = capsys.readouterr()
    assert "whole team" in out.err and "npm run seed -- --replace-team-data" in out.err
    assert "s3cret-pw" not in out.err + out.out
    assert on_postgres == []


def test_with_the_flag_it_goes_ahead_on_postgres(on_postgres):
    with pytest.raises(AssertionError, match="connected"):
        seed.main(["--replace-team-data"])
    assert on_postgres == ["postgresql+psycopg://postgres.abc:s3cret-pw@aws-0-eu.pooler.supabase.com:5432/postgres"]


def test_a_people_row_and_who_added_are_cleared(db_file):
    """Reloading drops everything, people included, and the sample rows have nobody on them."""
    seed.main([])
    engine = db.make_engine(db.sqlite_url(db_file))
    with engine.begin() as conn:
        conn.execute(db.people.insert().values(id="p1", email="alex.rivera@example.com"))
        conn.execute(organizations.update().values(created_by="p1", updated_by="p1"))
    engine.dispose()
    seed.main([])
    engine = db.make_engine(db.sqlite_url(db_file))
    with engine.connect() as conn:
        assert conn.execute(select(db.people)).all() == []
        assert {tuple(r) for r in conn.execute(select(organizations.c.created_by, organizations.c.updated_by))} == {
            (None, None)
        }
    engine.dispose()
