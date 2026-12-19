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
}
