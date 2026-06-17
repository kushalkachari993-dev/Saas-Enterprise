"""tenant plans

Revision ID: 0014_tenant_plans
Revises: 0013_user_mfa
Create Date: 2026-06-17
"""

from alembic import op
import sqlalchemy as sa


revision = "0014_tenant_plans"
down_revision = "0013_user_mfa"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tenants", sa.Column("plan_key", sa.String(length=40), nullable=False, server_default="free"))
    op.add_column("tenants", sa.Column("plan_status", sa.String(length=40), nullable=False, server_default="active"))
    op.add_column("tenants", sa.Column("trial_ends_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("tenants", "trial_ends_at")
    op.drop_column("tenants", "plan_status")
    op.drop_column("tenants", "plan_key")
