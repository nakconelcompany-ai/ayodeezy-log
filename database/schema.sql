CREATE TABLE IF NOT EXISTS app_users (
  firebase_uid TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_verification_codes (
  id BIGSERIAL PRIMARY KEY,
  firebase_uid TEXT NOT NULL,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= 5),
  consumed BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_verification_codes_user_created_idx
  ON email_verification_codes (firebase_uid, created_at DESC);
CREATE INDEX IF NOT EXISTS email_verification_codes_expiry_idx
  ON email_verification_codes (expires_at);

ALTER TABLE email_verification_codes ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS payments (
  reference TEXT PRIMARY KEY,
  firebase_uid TEXT NOT NULL REFERENCES app_users(firebase_uid),
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Every naira movement. The balance is the sum of these rows.
CREATE TABLE IF NOT EXISTS ledger (
  id BIGSERIAL PRIMARY KEY,
  firebase_uid TEXT NOT NULL REFERENCES app_users(firebase_uid),
  amount_kobo BIGINT NOT NULL,
  kind TEXT NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ledger_user_idx ON ledger (firebase_uid, created_at DESC);

CREATE TABLE IF NOT EXISTS wallet_pins (
  firebase_uid TEXT PRIMARY KEY REFERENCES app_users(firebase_uid),
  salt TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  firebase_uid TEXT NOT NULL REFERENCES app_users(firebase_uid),
  product TEXT NOT NULL,
  country TEXT NOT NULL,
  price_kobo BIGINT NOT NULL,
  provider_id BIGINT,
  phone TEXT,
  code TEXT,
  status TEXT NOT NULL DEFAULT 'buying',
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (firebase_uid, id DESC);
