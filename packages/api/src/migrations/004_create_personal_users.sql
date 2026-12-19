ALTER TABLE app_users ADD COLUMN IF NOT EXISTS postal_address TEXT;

CREATE TABLE IF NOT EXISTS personal_users (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_subject TEXT NOT NULL REFERENCES app_users(subject),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  postal_address TEXT NOT NULL
);
