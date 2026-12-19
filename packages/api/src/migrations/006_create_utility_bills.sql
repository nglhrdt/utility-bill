CREATE UNIQUE INDEX IF NOT EXISTS assets_owner_id_idx ON assets (owner_subject, id);

CREATE TABLE IF NOT EXISTS utility_bills (
  owner_subject TEXT NOT NULL REFERENCES app_users(subject),
  asset_id INTEGER NOT NULL,
  year INTEGER NOT NULL CHECK (year BETWEEN 1900 AND 9999),
  positions JSONB NOT NULL,
  fee_changes JSONB NOT NULL,
  PRIMARY KEY (owner_subject, asset_id, year),
  FOREIGN KEY (owner_subject, asset_id) REFERENCES assets(owner_subject, id)
);
