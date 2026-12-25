import type { MonthlyFeeChange, SaveUtilityBill, UtilityBill } from "@utility-bill/shared";
import type { Pool } from "pg";

type BillRow = SaveUtilityBill & { assetId: number; year: number; feeChanges: MonthlyFeeChange[] };

function calculateBill(bill: BillRow): UtilityBill {
  const totalCents = bill.positions.reduce((sum, position) => sum + position.amountCents, 0);
  let paidCents = 0;
  let currentFee = 0;
  for (let month = 1; month <= 12; month++) {
    for (const change of bill.feeChanges) {
      if (change.year < bill.year || (change.year === bill.year && change.month <= month)) currentFee = change.amountCents;
    }
    paidCents += currentFee;
  }
  const { feeChanges: _feeChanges, ...result } = bill;
  return { ...result, totalCents, paidCents, balanceCents: totalCents - paidCents };
}

const fields = `b.asset_id AS "assetId", b.year, b.positions, a.fee_changes AS "feeChanges"`;

export class UtilityBillService {
  constructor(private readonly pool: Pool) {}

  async list(subject: string, assetId: number): Promise<UtilityBill[] | null> {
    const asset = await this.pool.query("SELECT 1 FROM assets WHERE owner_subject = $1 AND id = $2", [subject, assetId]);
    if (!asset.rows.length) return null;
    const result = await this.pool.query<BillRow>(
      `SELECT ${fields} FROM utility_bills b JOIN assets a ON a.owner_subject = b.owner_subject AND a.id = b.asset_id
       WHERE b.owner_subject = $1 AND b.asset_id = $2 ORDER BY b.year DESC`,
      [subject, assetId]
    );
    return result.rows.map(calculateBill);
  }

  async create(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<UtilityBill | "not-found" | "conflict"> {
    const result = await this.pool.query<BillRow>(
      `WITH saved AS (
         INSERT INTO utility_bills (owner_subject, asset_id, year, positions)
         SELECT $1, id, $3, $4::jsonb FROM assets WHERE owner_subject = $1 AND id = $2
         ON CONFLICT DO NOTHING RETURNING *
       )
       SELECT ${fields} FROM saved b JOIN assets a ON a.owner_subject = b.owner_subject AND a.id = b.asset_id`,
      [subject, assetId, year, JSON.stringify(input.positions)]
    );
    if (result.rows[0]) return calculateBill(result.rows[0]);
    const asset = await this.pool.query("SELECT 1 FROM assets WHERE owner_subject = $1 AND id = $2", [subject, assetId]);
    return asset.rows.length ? "conflict" : "not-found";
  }

  async update(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<UtilityBill | null> {
    const result = await this.pool.query<BillRow>(
      `WITH saved AS (
         UPDATE utility_bills SET positions = $4::jsonb
         WHERE owner_subject = $1 AND asset_id = $2 AND year = $3 RETURNING *
       )
       SELECT ${fields} FROM saved b JOIN assets a ON a.owner_subject = b.owner_subject AND a.id = b.asset_id`,
      [subject, assetId, year, JSON.stringify(input.positions)]
    );
    return result.rows[0] ? calculateBill(result.rows[0]) : null;
  }
}
