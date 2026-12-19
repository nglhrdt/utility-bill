import type { Pool } from "pg";

export async function migrate(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_users (
      subject TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    "INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING",
    ["001_create_app_users.sql"]
  );
  await pool.query("DROP TABLE IF EXISTS landlords");
  await pool.query(
    "DELETE FROM schema_migrations WHERE name = $1",
    ["002_create_landlords.sql"]
  );
  await pool.query(
    "INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING",
    ["003_drop_landlords.sql"]
  );
  await pool.query("ALTER TABLE app_users ADD COLUMN IF NOT EXISTS postal_address TEXT");
  await pool.query(`
    CREATE TABLE IF NOT EXISTS personal_users (
      id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      owner_subject TEXT NOT NULL REFERENCES app_users(subject),
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      postal_address TEXT NOT NULL
    )
  `);
  await pool.query(
    "INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING",
    ["004_create_personal_users.sql"]
  );
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS personal_users_owner_id_idx
    ON personal_users (owner_subject, id)
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      owner_subject TEXT NOT NULL REFERENCES app_users(subject),
      type TEXT NOT NULL CHECK (type IN ('house', 'apartment')),
      postal_address TEXT NOT NULL,
      landlord_user_id INTEGER,
      tenant_user_id INTEGER,
      CHECK (landlord_user_id IS DISTINCT FROM tenant_user_id),
      FOREIGN KEY (owner_subject, landlord_user_id) REFERENCES personal_users(owner_subject, id),
      FOREIGN KEY (owner_subject, tenant_user_id) REFERENCES personal_users(owner_subject, id)
    )
  `);
  await pool.query(
    "INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING",
    ["005_create_assets.sql"]
  );
  await pool.query("CREATE UNIQUE INDEX IF NOT EXISTS assets_owner_id_idx ON assets (owner_subject, id)");
  await pool.query(`
    CREATE TABLE IF NOT EXISTS utility_bills (
      owner_subject TEXT NOT NULL REFERENCES app_users(subject),
      asset_id INTEGER NOT NULL,
      year INTEGER NOT NULL CHECK (year BETWEEN 1900 AND 9999),
      positions JSONB NOT NULL,
      fee_changes JSONB NOT NULL,
      PRIMARY KEY (owner_subject, asset_id, year),
      FOREIGN KEY (owner_subject, asset_id) REFERENCES assets(owner_subject, id)
    )
  `);
  await pool.query(
    "INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING",
    ["006_create_utility_bills.sql"]
  );
}
