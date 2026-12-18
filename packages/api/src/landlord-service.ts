import type { CreateLandlord, Landlord } from "@utility-bill/shared";
import type { Pool } from "pg";

export class LandlordService {
  constructor(private readonly pool: Pool) {}

  async list(): Promise<Landlord[]> {
    const result = await this.pool.query<Landlord>(
      `SELECT id, name, email, postal_address AS "postalAddress"
       FROM landlords ORDER BY name, id`
    );
    return result.rows;
  }

  async create(input: CreateLandlord): Promise<Landlord> {
    const result = await this.pool.query<Landlord>(
      `INSERT INTO landlords (name, email, postal_address)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, postal_address AS "postalAddress"`,
      [input.name, input.email, input.postalAddress]
    );
    return result.rows[0];
  }
}
