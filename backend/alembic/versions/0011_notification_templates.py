"""notification templates

Revision ID: 0011_notification_templates
Revises: 0010_customer_group_management
Create Date: 2026-06-14
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0011_notification_templates"
down_revision = "0010_customer_group_management"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "notification_templates",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("template_type", sa.String(length=80), nullable=False, server_default="general"),
        sa.Column("channel", sa.String(length=40), nullable=False, server_default="whatsapp"),
        sa.Column("body", sa.String(length=4000), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("tenant_id", "name", name="uq_tenant_notification_template_name"),
    )


def downgrade() -> None:
    op.drop_table("notification_templates")
