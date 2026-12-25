CREATE TABLE app_users (
  subject TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  postal_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE personal_users (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_subject TEXT NOT NULL REFERENCES app_users(subject),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  postal_address TEXT NOT NULL
);

CREATE UNIQUE INDEX personal_users_owner_id_idx ON personal_users (owner_subject, id);

CREATE TABLE assets (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_subject TEXT NOT NULL REFERENCES app_users(subject),
  type TEXT NOT NULL CHECK (type IN ('house', 'apartment')),
  postal_address TEXT NOT NULL,
  landlord_user_id INTEGER,
  tenant_user_id INTEGER,
  fee_changes JSONB NOT NULL DEFAULT '[]'::jsonb,
  CHECK (landlord_user_id IS DISTINCT FROM tenant_user_id),
  FOREIGN KEY (owner_subject, landlord_user_id) REFERENCES personal_users(owner_subject, id),
  FOREIGN KEY (owner_subject, tenant_user_id) REFERENCES personal_users(owner_subject, id)
);

CREATE UNIQUE INDEX assets_owner_id_idx ON assets (owner_subject, id);

CREATE TABLE utility_bills (
  owner_subject TEXT NOT NULL REFERENCES app_users(subject),
  asset_id INTEGER NOT NULL,
  year INTEGER NOT NULL CHECK (year BETWEEN 1900 AND 9999),
  positions JSONB NOT NULL,
  PRIMARY KEY (owner_subject, asset_id, year),
  FOREIGN KEY (owner_subject, asset_id) REFERENCES assets(owner_subject, id)
);
