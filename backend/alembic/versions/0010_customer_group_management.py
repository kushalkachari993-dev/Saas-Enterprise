"""customer group management

Revision ID: 0010_customer_group_management
Revises: 0009_customer_groups
Create Date: 2026-06-13
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
import uuid


revision = "0010_customer_group_management"
down_revision = "0009_customer_groups"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "customer_groups",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.String(length=500)),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("tenant_id", "name", name="uq_tenant_customer_group_name"),
    )
    connection = op.get_bind()
    groups = connection.execute(sa.text("select tenant_id, customer_group from customers where customer_group is not null and customer_group <> '' group by tenant_id, customer_group"))
    for tenant_id, name in groups:
        connection.execute(
            sa.text("insert into customer_groups (id, tenant_id, name, description, is_active) values (:id, :tenant_id, :name, :description, true) on conflict do nothing"),
            {"id": uuid.uuid4(), "tenant_id": tenant_id, "name": name, "description": "Imported from existing customers"},
        )


def downgrade() -> None:
    op.drop_table("customer_groups")
