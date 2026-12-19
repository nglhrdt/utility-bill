CREATE UNIQUE INDEX IF NOT EXISTS personal_users_owner_id_idx
ON personal_users (owner_subject, id);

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
);
