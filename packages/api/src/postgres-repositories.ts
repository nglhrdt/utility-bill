import type { Asset, CreateAsset, MonthlyFeeChange, SaveUtilityBill } from "@utility-bill/shared";
import type { Pool } from "pg";
import type { AssetRepository, BillData, DataAccess, StatementData, UtilityBillRepository } from "./repositories.js";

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

export class PostgresAssetRepository implements AssetRepository {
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

  async findPostalAddress(subject: string, assetId: number): Promise<string | null> {
    const result = await this.pool.query<{ postalAddress: string }>(
      `SELECT postal_address AS "postalAddress" FROM assets WHERE owner_subject = $1 AND id = $2`,
      [subject, assetId]
    );
    return result.rows[0]?.postalAddress ?? null;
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

const billFields = `b.asset_id AS "assetId", b.year, b.positions, a.fee_changes AS "feeChanges"`;

export class PostgresUtilityBillRepository implements UtilityBillRepository {
  constructor(private readonly pool: Pool) {}

  async assetExists(subject: string, assetId: number): Promise<boolean> {
    const result = await this.pool.query("SELECT 1 FROM assets WHERE owner_subject = $1 AND id = $2", [subject, assetId]);
    return result.rows.length > 0;
  }

  async findStatement(subject: string, assetId: number, year: number): Promise<StatementData | null> {
    const result = await this.pool.query<BillData & {
      assetAddress: string; landlordName: string; landlordAddress: string | null;
      tenantName: string; tenantAddress: string | null;
    }>(
      `SELECT ${billFields}, a.postal_address AS "assetAddress",
         COALESCE(landlord.name, owner.name) AS "landlordName",
         CASE WHEN a.landlord_user_id IS NULL THEN owner.postal_address ELSE landlord.postal_address END AS "landlordAddress",
         COALESCE(tenant.name, owner.name) AS "tenantName",
         CASE WHEN a.tenant_user_id IS NULL THEN owner.postal_address ELSE tenant.postal_address END AS "tenantAddress"
       FROM utility_bills b JOIN assets a ON a.owner_subject = b.owner_subject AND a.id = b.asset_id ${assetJoins}
       WHERE b.owner_subject = $1 AND b.asset_id = $2 AND b.year = $3`,
      [subject, assetId, year]
    );
    const row = result.rows[0];
    if (!row) return null;
    const { assetAddress, landlordName, landlordAddress, tenantName, tenantAddress, ...bill } = row;
    return {
      bill,
      assetAddress,
      landlord: { name: landlordName, postalAddress: landlordAddress },
      tenant: { name: tenantName, postalAddress: tenantAddress }
    };
  }

  async list(subject: string, assetId: number): Promise<BillData[]> {
    const result = await this.pool.query<BillData>(
      `SELECT ${billFields} FROM utility_bills b JOIN assets a ON a.owner_subject = b.owner_subject AND a.id = b.asset_id
       WHERE b.owner_subject = $1 AND b.asset_id = $2 ORDER BY b.year DESC`,
      [subject, assetId]
    );
    return result.rows;
  }

  async create(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<BillData | null> {
    const result = await this.pool.query<BillData>(
      `WITH saved AS (
         INSERT INTO utility_bills (owner_subject, asset_id, year, positions)
         SELECT $1, id, $3, $4::jsonb FROM assets WHERE owner_subject = $1 AND id = $2
         ON CONFLICT DO NOTHING RETURNING *
       )
       SELECT ${billFields} FROM saved b JOIN assets a ON a.owner_subject = b.owner_subject AND a.id = b.asset_id`,
      [subject, assetId, year, JSON.stringify(input.positions)]
    );
    return result.rows[0] ?? null;
  }

  async update(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<BillData | null> {
    const result = await this.pool.query<BillData>(
      `WITH saved AS (
         UPDATE utility_bills SET positions = $4::jsonb
         WHERE owner_subject = $1 AND asset_id = $2 AND year = $3 RETURNING *
       )
       SELECT ${billFields} FROM saved b JOIN assets a ON a.owner_subject = b.owner_subject AND a.id = b.asset_id`,
      [subject, assetId, year, JSON.stringify(input.positions)]
    );
    return result.rows[0] ?? null;
  }
}

export function createPostgresDataAccess(pool: Pool): DataAccess {
  return {
    assets: new PostgresAssetRepository(pool),
    utilityBills: new PostgresUtilityBillRepository(pool),
    async checkHealth() { await pool.query("SELECT 1"); }
  };
}
