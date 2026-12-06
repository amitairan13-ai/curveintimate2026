-- Customer accounts. Optional: guest checkout keeps working.
CREATE TABLE IF NOT EXISTS customers (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) <= 160),
  password_hash  text NOT NULL,
  name           text NOT NULL DEFAULT '' CHECK (length(name) <= 100),
  phone          text NOT NULL DEFAULT '' CHECK (length(phone) <= 20),
  address        jsonb NOT NULL DEFAULT '{}'::jsonb,
  token_version  integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  last_login_at  timestamptz
);
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;

-- Orders placed while signed in belong to that account. Only these are shown in "My orders",
-- so nobody can see someone else's guest orders by signing up with their email.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES customers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders (customer_id, created_at DESC) WHERE customer_id IS NOT NULL;
