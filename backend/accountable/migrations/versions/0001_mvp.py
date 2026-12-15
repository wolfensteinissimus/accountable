"""The four MVP tables, as they were before sign-in (value_cents as a 64-bit integer).

Revision ID: 0001
Revises:
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

from accountable.db import schema_of

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def _timestamps() -> list[sa.Column]:
    return [sa.Column("created_at", sa.String, nullable=False), sa.Column("updated_at", sa.String, nullable=False)]


def upgrade() -> None:
    schema = schema_of(op.get_bind())
    ref = f"{schema}." if schema else ""
    op.create_table(
        "organizations",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("website", sa.String),
        sa.Column("industry", sa.String),
        sa.Column("notes", sa.Text),
        *_timestamps(),
        schema=schema,
    )
    op.create_table(
        "contacts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("email", sa.String),
        sa.Column("phone", sa.String),
        sa.Column("job_title", sa.String),
        sa.Column("organization_id", sa.Integer, sa.ForeignKey(f"{ref}organizations.id")),
        sa.Column("status", sa.String, nullable=False),
        *_timestamps(),
        schema=schema,
    )
    op.create_index("ix_contacts_organization_id", "contacts", ["organization_id"], schema=schema)
    op.create_table(
        "deals",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("organization_id", sa.Integer, sa.ForeignKey(f"{ref}organizations.id")),
        sa.Column("contact_id", sa.Integer, sa.ForeignKey(f"{ref}contacts.id")),
        sa.Column("stage", sa.String, nullable=False),
        sa.Column("value_cents", sa.BigInteger, nullable=False),
        sa.Column("probability", sa.Integer, nullable=False),
        sa.Column("close_date", sa.String),
        sa.Column("position", sa.Integer, nullable=False),
        *_timestamps(),
        schema=schema,
    )
    op.create_index("ix_deals_organization_id", "deals", ["organization_id"], schema=schema)
    op.create_index("ix_deals_contact_id", "deals", ["contact_id"], schema=schema)
    op.create_index("ix_deals_stage_position", "deals", ["stage", "position"], schema=schema)
    op.create_table(
        "activities",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("type", sa.String, nullable=False),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("occurred_at", sa.String, nullable=False),
        sa.Column("contact_id", sa.Integer, sa.ForeignKey(f"{ref}contacts.id")),
        sa.Column("deal_id", sa.Integer, sa.ForeignKey(f"{ref}deals.id")),
        sa.Column("follow_up_date", sa.String),
        sa.Column("done", sa.Boolean, nullable=False),
        *_timestamps(),
        sa.CheckConstraint(
            sa.or_(sa.column("contact_id").isnot(None), sa.column("deal_id").isnot(None)), name="activity_has_link"
        ),
        schema=schema,
    )
    op.create_index("ix_activities_contact_id", "activities", ["contact_id"], schema=schema)
    op.create_index("ix_activities_deal_id", "activities", ["deal_id"], schema=schema)
    op.create_index("ix_activities_follow_up", "activities", ["follow_up_date", "done"], schema=schema)


def downgrade() -> None:
    schema = schema_of(op.get_bind())
    for table in ("activities", "deals", "contacts", "organizations"):
        op.drop_table(table, schema=schema)
