-- AI Multi-Tenant Business Management SaaS
-- PostgreSQL schema draft for the MVP.
-- Rule: every business-specific table contains tenant_id.

create extension if not exists pgcrypto;

create table tenants (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  slug text not null unique,
  domain text,
  logo_url text,
  industry text not null default 'natural_rubber',
  status text not null default 'active',
  brand_color text not null default '#1f7a4d',
  contact_phone text,
  whatsapp_phone text,
  location text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text unique,
  phone text unique,
  password_hash text not null,
  is_platform_admin boolean not null default false,
  disabled_at timestamptz,
  created_at timestamptz not null default now()
);

create table roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null
);

create table permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  description text not null
);

create table role_permissions (
  role_id uuid not null references roles(id) on delete cascade,
  permission_id uuid not null references permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table tenant_users (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role_id uuid not null references roles(id),
  invitation_status text not null default 'active',
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

create table tenant_invitations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  invited_by uuid references users(id),
  invitee_contact text not null,
  role_id uuid not null references roles(id),
  status text not null default 'pending',
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  location text,
  customer_type text not null default 'retail',
  payment_status text not null default 'current',
  notification_preference text not null default 'whatsapp',
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  phone text,
  location text,
  reliability_score numeric(5,2) not null default 0,
  created_at timestamptz not null default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null,
  grade text,
  unit_type text not null,
  default_price numeric(12,2) not null default 0,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  unique (tenant_id, name, grade)
);

create table daily_prices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  product_id uuid not null references products(id),
  price_date date not null,
  price numeric(12,2) not null,
  previous_price numeric(12,2),
  source text not null default 'manual',
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  unique (tenant_id, product_id, price_date)
);

create table inventory_batches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  product_id uuid not null references products(id),
  supplier_id uuid references suppliers(id),
  warehouse_location text not null default 'main',
  quantity numeric(14,3) not null,
  reserved_quantity numeric(14,3) not null default 0,
  damaged_quantity numeric(14,3) not null default 0,
  quality_grade text,
  received_at timestamptz not null default now()
);

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  product_id uuid not null references products(id),
  inventory_batch_id uuid references inventory_batches(id),
  movement_type text not null,
  quantity numeric(14,3) not null,
  reason text,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);

create table purchase_orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  supplier_id uuid not null references suppliers(id),
  purchase_date date not null,
  total_amount numeric(14,2) not null default 0,
  payment_status text not null default 'pending',
  transport_status text not null default 'incoming',
  created_at timestamptz not null default now()
);

create table purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  purchase_order_id uuid not null references purchase_orders(id) on delete cascade,
  product_id uuid not null references products(id),
  quantity numeric(14,3) not null,
  price_per_unit numeric(12,2) not null,
  quality_grade text
);

create table sales_orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  customer_id uuid not null references customers(id),
  order_date date not null,
  total_amount numeric(14,2) not null default 0,
  payment_status text not null default 'pending',
  dispatch_status text not null default 'pending',
  delivery_status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table sales_order_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  sales_order_id uuid not null references sales_orders(id) on delete cascade,
  product_id uuid not null references products(id),
  quantity numeric(14,3) not null,
  price_per_unit numeric(12,2) not null
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  party_type text not null,
  party_id uuid not null,
  amount_due numeric(14,2) not null,
  amount_paid numeric(14,2) not null default 0,
  due_date date,
  payment_mode text,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table shipments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  sales_order_id uuid references sales_orders(id),
  status text not null default 'collection',
  origin text,
  destination text,
  expected_delivery_date date,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  channel text not null,
  audience text not null,
  template_key text,
  message text not null,
  scheduled_for timestamptz,
  status text not null default 'draft',
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);

create table notification_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  notification_id uuid not null references notifications(id) on delete cascade,
  customer_id uuid references customers(id),
  channel text not null,
  delivery_status text not null default 'queued',
  provider_message_id text,
  error_message text,
  sent_at timestamptz
);

create table ai_insights (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  insight_type text not null,
  prompt_context jsonb not null default '{}'::jsonb,
  generated_text text not null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table business_pages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade unique,
  is_published boolean not null default false,
  public_slug text not null unique,
  about text,
  catalogue jsonb not null default '[]'::jsonb,
  enquiry_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table business_enquiries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  business_page_id uuid references business_pages(id) on delete cascade,
  customer_name text not null,
  contact text,
  product_interest text,
  requested_quantity text,
  message text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table subscription_plans (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  monthly_price numeric(12,2) not null,
  limits jsonb not null default '{}'::jsonb
);

create table tenant_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  plan_id uuid not null references subscription_plans(id),
  status text not null default 'active',
  started_at timestamptz not null default now(),
  renews_at timestamptz
);

create table usage_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  usage_type text not null,
  quantity numeric(14,3) not null default 1,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  actor_user_id uuid references users(id),
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_customers_tenant on customers(tenant_id);
create index idx_products_tenant on products(tenant_id);
create index idx_daily_prices_tenant_date on daily_prices(tenant_id, price_date desc);
create index idx_inventory_batches_tenant_product on inventory_batches(tenant_id, product_id);
create index idx_sales_orders_tenant_date on sales_orders(tenant_id, order_date desc);
create index idx_purchase_orders_tenant_date on purchase_orders(tenant_id, purchase_date desc);
create index idx_notifications_tenant_status on notifications(tenant_id, status);
create index idx_tenant_invitations_tenant on tenant_invitations(tenant_id);
create index idx_business_enquiries_tenant on business_enquiries(tenant_id);
