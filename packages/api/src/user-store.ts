import type { Pool } from "pg";
import type { VerifiedIdentity } from "./auth.js";

export class UserStore {
  constructor(private readonly pool: Pool) {}

  async upsertUser(identity: VerifiedIdentity): Promise<void> {
    await this.pool.query(
      `INSERT INTO app_users (subject, name, email)
       VALUES ($1, $2, $3)
       ON CONFLICT (subject)
       DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, updated_at = NOW()`,
      [identity.sub, identity.name, identity.email]
    );
  }
}
