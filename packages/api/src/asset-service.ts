import type { Asset, CreateAsset, MonthlyFeeChange } from "@utility-bill/shared";
import type { Pool } from "pg";

const assetFields = `
  a.id, a.type, a.postal_address AS "postalAddress",
  a.landlord_user_id AS "landlordId", a.tenant_user_id AS "tenantId",
  a.fee_changes AS "feeChanges",
  COALESCE(landlord.name, owner.name) AS "landlordName",
  COALESCE(tenant.name, owner.name) AS "tenantName"
`;

const assetJoins = `
  JOIN app_users owner ON owner.subject = a.owner_subject
  LEFT JOIN personal_users landlord ON landlord.owner_subject = a.owner_subject AND landlord.id = a.landlord_user_id
  LEFT JOIN personal_users tenant ON tenant.owner_subject = a.owner_subject AND tenant.id = a.tenant_user_id
`;

export class AssetService {
  constructor(private readonly pool: Pool) {}

  async list(subject: string): Promise<Asset[]> {
    const result = await this.pool.query<Asset>(
      `SELECT ${assetFields} FROM assets a ${assetJoins}
       WHERE a.owner_subject = $1 ORDER BY a.id`,
      [subject]
    );
    return result.rows;
  }

  async updateFees(subject: string, assetId: number, feeChanges: MonthlyFeeChange[]): Promise<boolean> {
    const result = await this.pool.query(
      "UPDATE assets SET fee_changes = $3::jsonb WHERE owner_subject = $1 AND id = $2 RETURNING id",
      [subject, assetId, JSON.stringify(feeChanges)]
    );
    return result.rows.length > 0;
  }

  async create(subject: string, input: CreateAsset): Promise<Asset | null> {
    const result = await this.pool.query<Asset>(
      `WITH inserted AS (
         INSERT INTO assets (owner_subject, type, postal_address, landlord_user_id, tenant_user_id)
         SELECT $1, $2, $3, $4::integer, $5::integer
         WHERE ($4::integer IS NULL OR EXISTS (
           SELECT 1 FROM personal_users WHERE owner_subject = $1 AND id = $4::integer
         )) AND ($5::integer IS NULL OR EXISTS (
           SELECT 1 FROM personal_users WHERE owner_subject = $1 AND id = $5::integer
         ))
         RETURNING *
       )
       SELECT ${assetFields} FROM inserted a ${assetJoins}`,
      [subject, input.type, input.postalAddress, input.landlordId, input.tenantId]
    );
    return result.rows[0] ?? null;
  }
}
