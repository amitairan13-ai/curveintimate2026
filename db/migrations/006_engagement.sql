-- Marketing consent list, favourites, post-delivery feedback, admin notifications and an email outbox.

-- People who agreed to receive offers and updates. One row per person, found by email or phone.
CREATE TABLE IF NOT EXISTS subscribers (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email            text UNIQUE CHECK (email IS NULL OR (email = lower(email) AND length(email) <= 160)),
  phone            text UNIQUE CHECK (phone IS NULL OR phone ~ '^[6-9][0-9]{9}$'),
  name             text NOT NULL DEFAULT '' CHECK (length(name) <= 100),
  email_opt_in     boolean NOT NULL DEFAULT false,
  phone_opt_in     boolean NOT NULL DEFAULT false,   -- SMS / WhatsApp
  source           text NOT NULL DEFAULT '' CHECK (length(source) <= 40),
  customer_id      uuid REFERENCES customers(id) ON DELETE SET NULL,
  consented_at     timestamptz,
  consent_ip       text NOT NULL DEFAULT '',
  unsubscribed_at  timestamptz,
  unsub_token      text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
ALTER TABLE subscribers ENABLE ROW LEVEL SECURITY;

-- Products people saved as favourites. Guests are identified by a random browser id.
CREATE TABLE IF NOT EXISTS favourites (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id   uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  visitor_id   text NOT NULL CHECK (length(visitor_id) BETWEEN 8 AND 64),
  customer_id  uuid REFERENCES customers(id) ON DELETE SET NULL,
  name         text NOT NULL DEFAULT '' CHECK (length(name) <= 100),
  email        text NOT NULL DEFAULT '' CHECK (length(email) <= 160),
  phone        text NOT NULL DEFAULT '' CHECK (length(phone) <= 20),
  handled_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, visitor_id)
);
CREATE INDEX IF NOT EXISTS favourites_recent_idx ON favourites (created_at DESC);
CREATE INDEX IF NOT EXISTS favourites_visitor_idx ON favourites (visitor_id);
ALTER TABLE favourites ENABLE ROW LEVEL SECURITY;

-- One feedback request per delivered order; filled in through a private link.
CREATE TABLE IF NOT EXISTS order_feedback (
  order_id        uuid PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  token           text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  requested_at    timestamptz NOT NULL DEFAULT now(),
  emailed_at      timestamptz,
  whatsapp_at     timestamptz,
  rating          smallint CHECK (rating BETWEEN 1 AND 5),
  fit             text CHECK (fit IN ('small', 'right', 'large')),
  comment         text NOT NULL DEFAULT '' CHECK (length(comment) <= 2000),
  submitted_at    timestamptz
);
CREATE INDEX IF NOT EXISTS order_feedback_submitted_idx ON order_feedback (submitted_at DESC) WHERE submitted_at IS NOT NULL;
ALTER TABLE order_feedback ENABLE ROW LEVEL SECURITY;

-- In-dashboard alerts for the owner and team.
CREATE TABLE IF NOT EXISTS admin_notifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (length(kind) <= 40),
  title       text NOT NULL CHECK (length(title) <= 200),
  body        text NOT NULL DEFAULT '' CHECK (length(body) <= 1000),
  link        text NOT NULL DEFAULT '' CHECK (length(link) <= 300),
  dedupe_key  text UNIQUE,
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_notifications_recent_idx ON admin_notifications (created_at DESC);
ALTER TABLE admin_notifications ENABLE ROW LEVEL SECURITY;

-- Emails waiting to be sent. Retried, never sent twice (dedupe_key), sendable later (send_after).
CREATE TABLE IF NOT EXISTS email_outbox (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key  text NOT NULL UNIQUE,
  to_addr     text NOT NULL CHECK (length(to_addr) <= 1000),
  subject     text NOT NULL CHECK (length(subject) <= 300),
  html        text NOT NULL,
  text_body   text NOT NULL DEFAULT '',
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempts    integer NOT NULL DEFAULT 0,
  last_error  text NOT NULL DEFAULT '',
  send_after  timestamptz NOT NULL DEFAULT now(),
  sent_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_outbox_due_idx ON email_outbox (send_after) WHERE status = 'pending';
ALTER TABLE email_outbox ENABLE ROW LEVEL SECURITY;

ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff'));

-- Privacy policy: explain analytics, offers and feedback — only if the owner hasn't edited it.
UPDATE pages SET body = E'This policy explains what personal information we collect, why, and the choices you have. We follow India''s Digital Personal Data Protection Act, 2023.\n\n## What we collect\n- Name, email, phone number and delivery address when you place an order or create an account.\n- Products you save as favourites, and the contact details you choose to give us with them.\n- Your rating and comments if you answer our feedback request after delivery.\n- Payment details are handled directly by our payment provider; we never see or store your card number.\n\n## How we use it\n- To process, deliver and support your order, and to contact you about it.\n- To send offers and updates by email, SMS or WhatsApp **only if you agreed**. Every message lets you unsubscribe.\n- To ask for feedback after delivery and improve our products.\n- With your permission, Google Analytics helps us understand how the website is used. You can decline in the cookie banner.\n\nWe do not sell your data.\n\n## Your choices\n- Unsubscribe from offers at any time using the link in any message, or by contacting us.\n- To access, correct or delete your information, contact us or our Grievance Officer (details at the bottom of every page).'
WHERE slug = 'privacy' AND body = E'This policy explains what personal information we collect and how we use it.\n\n## What we collect\n- Name, email, phone number and delivery address when you place an order.\n- Payment details are handled directly by our payment provider; we never see or store your card number.\n\n## How we use it\nOnly to process and deliver your order, and to contact you about it. We do not sell your data.\n\n## Your choices\nTo access or delete your information, contact us.';
