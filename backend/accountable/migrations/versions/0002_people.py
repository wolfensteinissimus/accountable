"""People, and who added and last changed each record (R88).

In batch mode, so SQLite rebuilds each table with its rows kept; the new columns start empty,
which the app shows as "Sample data".

Revision ID: 0002
Revises: 0001
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

from accountable.db import schema_of

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

RECORD_TABLES = ("organizations", "contacts", "deals", "activities")
WHO = ("created_by", "updated_by")


def upgrade() -> None:
    schema = schema_of(op.get_bind())
    ref = f"{schema}." if schema else ""
    op.create_table(
        "people",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("email", sa.Text, nullable=False),
        schema=schema,
    )
    for table in RECORD_TABLES:
        with op.batch_alter_table(table, schema=schema) as batch:
            for name in WHO:
                batch.add_column(sa.Column(name, sa.Text, sa.ForeignKey(f"{ref}people.id", name=f"fk_{table}_{name}")))


def downgrade() -> None:
    schema = schema_of(op.get_bind())
    for table in RECORD_TABLES:
        with op.batch_alter_table(table, schema=schema) as batch:
            for name in WHO:
                batch.drop_column(name)
    op.drop_table("people", schema=schema)
