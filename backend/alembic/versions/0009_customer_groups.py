"""customer groups

Revision ID: 0009_customer_groups
Revises: 0008_jobs
Create Date: 2026-06-13
"""

from alembic import op
import sqlalchemy as sa


revision = "0009_customer_groups"
down_revision = "0008_jobs"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("customers", sa.Column("customer_group", sa.String(length=120), nullable=False, server_default="general"))
    op.add_column("notifications", sa.Column("customer_group", sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column("notifications", "customer_group")
    op.drop_column("customers", "customer_group")
