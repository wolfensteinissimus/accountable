"""Alembic's environment: always runs on the connection the app hands it (see __init__.py)."""

from __future__ import annotations

from alembic import context
from sqlalchemy import Connection
from sqlalchemy.schema import CreateSchema

from accountable.db import metadata, schema_of

conn = context.config.attributes.get("connection")
if not isinstance(conn, Connection):
    raise TypeError("Run the migrations through accountable.migrations.upgrade(), which passes a connection.")

schema = schema_of(conn)
if schema is not None:
    conn.execute(CreateSchema(schema, if_not_exists=True))

context.configure(
    connection=conn,
    target_metadata=metadata,
    # SQLite can't alter a table's columns in place; batch mode rebuilds the table with its rows.
    render_as_batch=True,
    version_table_schema=schema,
)

with context.begin_transaction():
    context.run_migrations()
