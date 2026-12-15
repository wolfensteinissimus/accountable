"""Migrations and startup (spec §1, R102): a new database, a file from before migrations, no reseeding."""

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    event,
    func,
    insert,
    inspect,
    or_,
    select,
)
from sqlalchemy.exc import OperationalError
from sqlalchemy.pool import QueuePool

from accountable import db, migrations

STAMP = "2025-11-03T10:00:00"


def head() -> str | None:
    return ScriptDirectory(str(migrations.HERE)).get_current_head()


def version(engine) -> str | None:
    with engine.connect() as conn:
        return MigrationContext.configure(conn).get_current_revision()


def count(engine, table) -> int:
    with engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def ts() -> list[Column]:
    return [Column("created_at", String, nullable=False), Column("updated_at", String, nullable=False)]


def mvp_metadata() -> MetaData:
    """The four tables exactly as the MVP's db.py made them, before migrations existed."""
    m = MetaData()
    Table(
        "organizations",
        m,
        Column("id", Integer, primary_key=True),
        Column("name", String, nullable=False),
        Column("website", String),
        Column("industry", String),
        Column("notes", Text),
        *ts(),
    )
    Table(
        "contacts",
        m,
        Column("id", Integer, primary_key=True),
        Column("name", String, nullable=False),
        Column("email", String),
        Column("phone", String),
        Column("job_title", String),
        Column("organization_id", Integer, ForeignKey("organizations.id"), index=True),
        Column("status", String, nullable=False, default="lead"),
        *ts(),
    )
    Table(
        "deals",
        m,
        Column("id", Integer, primary_key=True),
        Column("name", String, nullable=False),
        Column("organization_id", Integer, ForeignKey("organizations.id"), index=True),
        Column("contact_id", Integer, ForeignKey("contacts.id"), index=True),
        Column("stage", String, nullable=False, default="new"),
        Column("value_cents", Integer, nullable=False),
        Column("probability", Integer, nullable=False),
        Column("close_date", String),
        Column("position", Integer, nullable=False, default=0),
        *ts(),
        Index("ix_deals_stage_position", "stage", "position"),
    )
    contact = Column("contact_id", Integer, ForeignKey("contacts.id"), index=True)
    deal = Column("deal_id", Integer, ForeignKey("deals.id"), index=True)
    Table(
        "activities",
        m,
        Column("id", Integer, primary_key=True),
        Column("type", String, nullable=False),
        Column("description", Text, nullable=False),
        Column("occurred_at", String, nullable=False),
        contact,
        deal,
        Column("follow_up_date", String),
        Column("done", Boolean, nullable=False, default=False),
        *ts(),
        CheckConstraint(or_(contact.isnot(None), deal.isnot(None)), name="activity_has_link"),
        Index("ix_activities_follow_up", "follow_up_date", "done"),
    )
    return m


MVP_ROWS = {
    "organizations": [
        {"id": 1, "name": "Brightwater Labs", "website": "https://brightwater.test", "industry": "Software"},
        {"id": 7, "name": "Élan Freight", "website": None, "industry": "Logistics", "notes": "Met at the expo"},
    ],
    "contacts": [
        {"id": 3, "name": "Dana Ito", "email": "dana@brightwater.test", "organization_id": 1, "status": "customer"},
        {"id": 4, "name": "Sol Marsh", "phone": "555 0101", "organization_id": None, "status": "lead"},
    ],
    "deals": [
        {
            "id": 5,
            "name": "Data platform pilot",
            "organization_id": 1,
            "contact_id": 3,
            "stage": "won",
            "value_cents": 4_850_000,
            "probability": 100,
            "close_date": "2025-10-30",
            "position": 0,
        },
        {
            "id": 9,
            "name": "Fleet tracking",
            "organization_id": 7,
            "contact_id": None,
            "stage": "new",
            "value_cents": 120_000,
            "probability": 10,
            "close_date": None,
            "position": 0,
        },
    ],
    "activities": [
        {"id": 11, "type": "call", "description": "Intro call", "occurred_at": STAMP, "contact_id": 3, "done": False},
        {
            "id": 12,
            "type": "stage_change",
            "description": "Moved from Negotiation to Won",
            "occurred_at": STAMP,
            "contact_id": 3,
            "deal_id": 5,
            "follow_up_date": "2025-11-10",
            "done": True,
        },
    ],
}


def mvp_file(path) -> dict[str, list[tuple]]:
    """Makes an MVP-era SQLite file with made-up rows; returns every row as written."""
    m = mvp_metadata()
    engine = db.make_engine(db.sqlite_url(path))
    with engine.begin() as conn:
        m.create_all(conn)
        for name, rows in MVP_ROWS.items():
            for row in rows:
                conn.execute(insert(m.tables[name]).values(created_at=STAMP, updated_at=STAMP, **row))
    engine.dispose()
    return rows_of(path, m)


def rows_of(path, m: MetaData) -> dict[str, list[tuple]]:
    """Every row of the MVP's columns, read through the MVP's tables."""
    engine = db.make_engine(db.sqlite_url(path))
    with engine.connect() as conn:
        out = {name: [tuple(r) for r in conn.execute(select(t).order_by(t.c.id))] for name, t in m.tables.items()}
    engine.dispose()
    return out


@pytest.fixture
def engine(db_file):
    e = db.make_engine(db.sqlite_url(db_file))
    yield e
    e.dispose()


def test_a_new_database_is_migrated_to_the_latest_version_and_seeded(engine):
    db.startup(engine)
    assert version(engine) == head() == "0002"
    assert count(engine, db.organizations) == 50
    assert count(engine, db.people) == 0


def test_the_migrated_tables_match_the_apps_tables(engine):
    """The migrations and db.py describe the same tables, indexes and links."""
    with engine.begin() as conn:
        migrations.upgrade(conn)
    with engine.connect() as conn:
        assert compare_metadata(MigrationContext.configure(conn), db.metadata) == []


def test_a_file_from_before_migrations_keeps_every_row(db_file, engine):
    before = mvp_file(db_file)
    db.startup(engine)
    assert version(engine) == "0002"
    assert rows_of(db_file, mvp_metadata()) == before
    for table in db.RECORD_TABLES:
        assert count(engine, table) == len(MVP_ROWS[table.name])  # not seeded on top
        with engine.connect() as conn:
            who = conn.execute(select(table.c.created_by, table.c.updated_by)).all()
        assert set(who) == {(None, None)}
    with engine.connect() as conn:
        assert [c["name"] for c in inspect(conn).get_check_constraints("activities")] == ["activity_has_link"]
        assert {i["name"] for i in inspect(conn).get_indexes("activities")} >= {
            "ix_activities_follow_up",
            "ix_activities_contact_id",
            "ix_activities_deal_id",
        }


def test_a_migrated_database_that_has_been_emptied_is_not_seeded_again(engine):
    db.startup(engine)
    with engine.begin() as conn:
        for table in reversed(db.RECORD_TABLES):
            conn.execute(table.delete())
    db.startup(engine)
    assert all(count(engine, table) == 0 for table in db.RECORD_TABLES)


def test_a_failing_migration_leaves_the_database_as_it_was_and_stops_startup(db_file, engine):
    before = mvp_file(db_file)
    # A table already named `people` makes 0002 fail part-way, after the file has been stamped.
    with engine.begin() as conn:
        Table("people", MetaData(), Column("id", Text, primary_key=True)).create(conn)
    with pytest.raises(OperationalError):
        db.startup(engine)
    assert version(engine) is None
    with engine.connect() as conn:
        assert "alembic_version" not in inspect(conn).get_table_names()
        assert "created_by" not in {c["name"] for c in inspect(conn).get_columns("organizations")}
    assert rows_of(db_file, mvp_metadata()) == before


def test_value_cents_holds_a_billion_dollars(engine):
    db.startup(engine)
    with engine.begin() as conn:
        conn.execute(db.deals.update().where(db.deals.c.id == 1).values(value_cents=100_000_000_000))
    with engine.connect() as conn:
        assert conn.execute(select(db.deals.c.value_cents).where(db.deals.c.id == 1)).scalar_one() == 100_000_000_000


def test_postgres_engine_puts_the_tables_in_their_own_schema():
    """Made without connecting: the tables go to `accountable`, through a small pool."""
    engine = db.make_engine("postgresql+psycopg://u:p@127.0.0.1:5432/postgres")
    assert engine.dialect.name == "postgresql"
    assert engine.get_execution_options()["schema_translate_map"] == {None: "accountable"}
    assert db.schema_of(engine) == "accountable"
    assert isinstance(engine.pool, QueuePool) and engine.pool.size() == 3
    engine.dispose()


def test_board_lock_sends_nothing_on_sqlite(engine):
    """SQLite makes writes wait their turn already; on Postgres it's pg_advisory_xact_lock (checked by hand)."""
    sent = []
    event.listen(engine, "before_cursor_execute", lambda *args: sent.append(args[2]))
    with engine.begin() as conn:
        db.board_lock(conn)
    assert sent == []
