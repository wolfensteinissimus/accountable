"""The database through SQLAlchemy Core: the tables, the engine for SQLite or Postgres, startup and locks.

The same `Table` objects serve both databases. On Postgres the tables live in the `accountable`
schema, through the engine's `schema_translate_map`; on SQLite they have no schema.

Deletes are carried out explicitly in rules.py (spec §3). Postgres enforces the foreign keys and
SQLite doesn't (turning it on would take a PRAGMA, which is raw SQL), so the rules clear or remove
what points to a record before the record itself, and behave the same on both.
"""

from __future__ import annotations

from collections.abc import Generator, Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Connection,
    Engine,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    func,
    inspect,
    or_,
    select,
)

SCHEMA = "accountable"
# Keys for Postgres's advisory locks: any two fixed numbers that nothing else on the database uses.
STARTUP_LOCK = 7_301_001
BOARD_LOCK = 7_301_002

metadata = MetaData()
WHO = ("created_by", "updated_by")


def _timestamps() -> list[Column]:
    return [Column("created_at", String, nullable=False), Column("updated_at", String, nullable=False)]


def _who(table: str) -> list[Column]:
    """Who added a record and who last changed it (R88): empty for sample data, no index (spec §3)."""
    return [Column(name, Text, ForeignKey("people.id", name=f"fk_{table}_{name}")) for name in WHO]


people = Table(
    "people",
    metadata,
    Column("id", Text, primary_key=True),
    Column("email", Text, nullable=False),
)

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("website", String),
    Column("industry", String),
    Column("notes", Text),
    *_timestamps(),
    *_who("organizations"),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("email", String),
    Column("phone", String),
    Column("job_title", String),
    Column("organization_id", Integer, ForeignKey("organizations.id"), index=True),
    Column("status", String, nullable=False, default="lead"),
    *_timestamps(),
    *_who("contacts"),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id"), index=True),
    Column("contact_id", Integer, ForeignKey("contacts.id"), index=True),
    Column("stage", String, nullable=False, default="new"),
    Column("value_cents", BigInteger, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", String),
    Column("position", Integer, nullable=False, default=0),
    *_timestamps(),
    *_who("deals"),
    Index("ix_deals_stage_position", "stage", "position"),
)

_activity_contact = Column("contact_id", Integer, ForeignKey("contacts.id"), index=True)
_activity_deal = Column("deal_id", Integer, ForeignKey("deals.id"), index=True)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", String, nullable=False),
    Column("description", Text, nullable=False),
    Column("occurred_at", String, nullable=False),
    _activity_contact,
    _activity_deal,
    Column("follow_up_date", String),
    Column("done", Boolean, nullable=False, default=False),
    *_timestamps(),
    *_who("activities"),
    CheckConstraint(or_(_activity_contact.isnot(None), _activity_deal.isnot(None)), name="activity_has_link"),
    Index("ix_activities_follow_up", "follow_up_date", "done"),
)

# The four record tables, in the order they can be loaded (each only points to those before it).
RECORD_TABLES = (organizations, contacts, deals, activities)


def version_table() -> Table:
    """Alembic's version table, for dropping it with the rest (in `accountable` on Postgres too)."""
    return Table("alembic_version", MetaData(), Column("version_num", String(32), primary_key=True))


def sqlite_url(path: Path) -> str:
    return f"sqlite:///{path}"


def make_engine(url: str) -> Engine:
    """An engine for a SQLite URL (`sqlite:///…`, its folder made if needed) or a `postgresql+psycopg://` one.

    SQLite runs with Python's `autocommit=False`, so DDL is inside the transaction too and a failed
    migration leaves the file as it was. Postgres gets a small pool (Supabase's free plan allows few
    connections) and puts the tables in the `accountable` schema.
    """
    if url.startswith("sqlite"):
        database = url.split(":///", 1)[1] if ":///" in url else ""
        if database and database != ":memory:":
            Path(database).parent.mkdir(parents=True, exist_ok=True)
        return create_engine(url, connect_args={"check_same_thread": False, "autocommit": False})
    return create_engine(
        url,
        pool_size=3,
        max_overflow=2,
        pool_pre_ping=True,
        execution_options={"schema_translate_map": {None: SCHEMA}},
    )


def is_postgres(conn: Connection | Engine) -> bool:
    return conn.dialect.name == "postgresql"


def schema_of(conn: Connection | Engine) -> str | None:
    """The schema the tables live in: `accountable` on Postgres, none on SQLite."""
    return SCHEMA if is_postgres(conn) else None


def has_accountable_tables(conn: Connection) -> bool:
    """Whether any of the app's tables exist (the version table included)."""
    names = set(inspect(conn).get_table_names(schema=schema_of(conn)))
    return bool(names & {*metadata.tables, "alembic_version"})


@contextmanager
def schema_change(engine: Engine) -> Generator[Connection]:
    """One transaction for migrating or reloading the database: all of it happens, or none of it does.

    On Postgres it holds an advisory lock throughout, so two starts at once (or a start and
    `npm run seed`) can't both change the tables; the second waits, then finds nothing to do.
    """
    with engine.connect() as conn:
        if is_postgres(conn):
            conn.execute(select(func.pg_advisory_lock(STARTUP_LOCK)))
            conn.commit()
        try:
            with conn.begin():
                yield conn
        finally:
            if is_postgres(conn):
                conn.execute(select(func.pg_advisory_unlock(STARTUP_LOCK)))
                conn.commit()


def startup(engine: Engine) -> None:
    """Bring the database up to date, and load the sample data if it had no Accountable tables before.

    A migration or seed that fails leaves the database as it was, and the error stops startup.
    """
    from . import migrations
    from .seed import seed

    with schema_change(engine) as conn:
        was_empty = not has_accountable_tables(conn)
        migrations.upgrade(conn)
        if was_empty:
            seed(conn)


def board_lock(conn: Connection) -> None:
    """Take the board's lock until this transaction ends, before anything that changes deal positions.

    Postgres runs requests side by side, so two moves could otherwise leave gaps or repeats. SQLite
    makes writes wait their turn already, so nothing is needed there.
    """
    if is_postgres(conn):
        conn.execute(select(func.pg_advisory_xact_lock(BOARD_LOCK)))


def get_conn(request: Request) -> Iterator[Connection]:
    """One transaction per request: committed on success, rolled back on any error."""
    with request.app.state.engine.begin() as conn:
        yield conn


# A route's database connection, for parameters such as `conn: Conn`.
Conn = Annotated[Connection, Depends(get_conn)]
