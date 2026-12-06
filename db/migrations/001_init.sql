-- Curve Intimate — initial schema
-- Money is stored as integer paise (₹1 = 100 paise) to avoid floating point errors.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE categories (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  description  text NOT NULL DEFAULT '',
  image_url    text,
  sort_order   integer NOT NULL DEFAULT 0,
  is_active    boolean NOT NULL DEFAULT true,
  -- Size guide for this product family: { "unit": "cm", "columns": [...], "rows": [[...]], "notes": "" }
  size_guide   jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name            text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  category_id     uuid REFERENCES categories(id) ON DELETE SET NULL,
  description     text NOT NULL DEFAULT '',
  fabric          text NOT NULL DEFAULT '',
  care            text NOT NULL DEFAULT '',
  fit_notes       text NOT NULL DEFAULT '',
  model_info      text NOT NULL DEFAULT '',
  -- Free list of specifications: [{ "label": "Padding", "value": "Lightly padded" }]
  specs           jsonb NOT NULL DEFAULT '[]'::jsonb,
  price           integer NOT NULL CHECK (price > 0),
  mrp             integer CHECK (mrp IS NULL OR mrp >= price),
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  is_featured     boolean NOT NULL DEFAULT false,
  is_new          boolean NOT NULL DEFAULT false,
  tags            text[] NOT NULL DEFAULT '{}',
  seo_title       text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT '',
  sort_order      integer NOT NULL DEFAULT 0,
  published_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_status_idx   ON products (status, sort_order, created_at DESC);
CREATE INDEX products_category_idx ON products (category_id) WHERE status = 'published';

CREATE TABLE product_images (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url         text NOT NULL,
  alt         text NOT NULL DEFAULT '',
  color       text,               -- optional: image belongs to this colour
  width       integer,
  height      integer,
  sort_order  integer NOT NULL DEFAULT 0
);
CREATE INDEX product_images_product_idx ON product_images (product_id, sort_order);

CREATE TABLE product_variants (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku         text NOT NULL UNIQUE,
  size        text NOT NULL,
  color       text NOT NULL DEFAULT '',
  color_hex   text,
  stock       integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  UNIQUE (product_id, size, color)
);
CREATE INDEX product_variants_product_idx ON product_variants (product_id);

CREATE TABLE orders (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number        text NOT NULL UNIQUE,
  idempotency_key     text UNIQUE,
  status              text NOT NULL CHECK (status IN (
                        'pending_payment','placed','confirmed','packed','shipped',
                        'delivered','cancelled','return_requested','returned','refunded','payment_review')),
  payment_method      text NOT NULL CHECK (payment_method IN ('cod','razorpay')),
  payment_status      text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','failed','refunded')),
  customer_name       text NOT NULL,
  customer_email      text NOT NULL,
  customer_phone      text NOT NULL,
  address_line1       text NOT NULL,
  address_line2       text NOT NULL DEFAULT '',
  city                text NOT NULL,
  state               text NOT NULL,
  pincode             text NOT NULL,
  subtotal            integer NOT NULL CHECK (subtotal >= 0),
  shipping_fee        integer NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
  cod_fee             integer NOT NULL DEFAULT 0 CHECK (cod_fee >= 0),
  total               integer NOT NULL CHECK (total >= 0),
  razorpay_order_id   text UNIQUE,
  razorpay_payment_id text,
  customer_note       text NOT NULL DEFAULT '',
  tracking_url        text NOT NULL DEFAULT '',
  internal_note       text NOT NULL DEFAULT '',
  stock_released      boolean NOT NULL DEFAULT false,
  reserved_until      timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_created_idx ON orders (created_at DESC);
CREATE INDEX orders_pending_idx ON orders (reserved_until) WHERE status = 'pending_payment';

CREATE TABLE order_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id  uuid REFERENCES products(id) ON DELETE SET NULL,
  variant_id  uuid REFERENCES product_variants(id) ON DELETE SET NULL,
  name        text NOT NULL,
  sku         text NOT NULL,
  size        text NOT NULL,
  color       text NOT NULL DEFAULT '',
  image_url   text,
  unit_price  integer NOT NULL CHECK (unit_price >= 0),
  quantity    integer NOT NULL CHECK (quantity > 0)
);
CREATE INDEX order_items_order_idx ON order_items (order_id);

CREATE TABLE order_events (
  id          bigserial PRIMARY KEY,
  order_id    uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status      text NOT NULL,
  note        text NOT NULL DEFAULT '',
  actor       text NOT NULL DEFAULT 'system',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_events_order_idx ON order_events (order_id, created_at);

CREATE TABLE settings (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pages (
  slug        text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title       text NOT NULL,
  body        text NOT NULL DEFAULT '',
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE admin_users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text NOT NULL UNIQUE,
  name           text NOT NULL DEFAULT 'Owner',
  password_hash  text NOT NULL,
  token_version  integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  actor       text NOT NULL,
  action      text NOT NULL,
  entity      text NOT NULL,
  entity_id   text,
  details     jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

-- Fixed-window rate limiting that works across serverless instances.
CREATE TABLE rate_limits (
  key           text PRIMARY KEY,
  window_start  timestamptz NOT NULL,
  count         integer NOT NULL
);

-- Order numbers: CI-100001, CI-100002, ...
CREATE SEQUENCE order_number_seq START 100001;

-- Lock down direct table access when hosted on Supabase (the app connects as the
-- database owner, which bypasses RLS; the public REST API gets nothing).
ALTER TABLE categories        ENABLE ROW LEVEL SECURITY;
ALTER TABLE products          ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_images    ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants  ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders            ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items       ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_events      ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings          ENABLE ROW LEVEL SECURITY;
ALTER TABLE pages             ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users       ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log         ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits       ENABLE ROW LEVEL SECURITY;
