import type { Pool } from "pg";
import type { CreateUser, UserListEntry } from "@utility-bill/shared";
import type { VerifiedIdentity } from "./auth.js";
import type { UserRepository } from "./repositories.js";

export class UserStore implements UserRepository {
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

  async list(subject: string): Promise<UserListEntry[]> {
    const result = await this.pool.query<UserListEntry>(
      `SELECT NULL::integer AS id, name, email, postal_address AS "postalAddress", true AS "isSelf"
       FROM app_users WHERE subject = $1
       UNION ALL
       SELECT id, name, email, postal_address AS "postalAddress", false AS "isSelf"
       FROM personal_users WHERE owner_subject = $1
       ORDER BY "isSelf" DESC, name, id`,
      [subject]
    );
    return result.rows;
  }

  async create(subject: string, input: CreateUser): Promise<UserListEntry> {
    const result = await this.pool.query<UserListEntry>(
      `INSERT INTO personal_users (owner_subject, name, email, postal_address)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, postal_address AS "postalAddress", false AS "isSelf"`,
      [subject, input.name, input.email, input.postalAddress]
    );
    return result.rows[0];
  }

  async updatePostalAddress(subject: string, address: string): Promise<void> {
    await this.pool.query(
      "UPDATE app_users SET postal_address = $2, updated_at = NOW() WHERE subject = $1",
      [subject, address]
    );
  }
}
