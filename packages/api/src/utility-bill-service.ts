import type { SaveUtilityBill, UtilityBill } from "@utility-bill/shared";
import type { Pool } from "pg";

type BillRow = SaveUtilityBill & { assetId: number; year: number };

function calculateBill(bill: BillRow): UtilityBill {
  const totalCents = bill.positions.reduce((sum, position) => sum + position.amountCents, 0);
  let paidCents = 0;
  let currentFee = 0;
  for (let month = 1; month <= 12; month++) {
    const change = bill.feeChanges.find((fee) => fee.month === month);
    if (change) currentFee = change.amountCents;
    paidCents += currentFee;
  }
  return { ...bill, totalCents, paidCents, balanceCents: totalCents - paidCents };
}

const fields = `asset_id AS "assetId", year, positions, fee_changes AS "feeChanges"`;

export class UtilityBillService {
  constructor(private readonly pool: Pool) {}

  async list(subject: string, assetId: number): Promise<UtilityBill[] | null> {
    const asset = await this.pool.query("SELECT 1 FROM assets WHERE owner_subject = $1 AND id = $2", [subject, assetId]);
    if (!asset.rows.length) return null;
    const result = await this.pool.query<BillRow>(
      `SELECT ${fields} FROM utility_bills WHERE owner_subject = $1 AND asset_id = $2 ORDER BY year DESC`,
      [subject, assetId]
    );
    return result.rows.map(calculateBill);
  }

  async create(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<UtilityBill | "not-found" | "conflict"> {
    const result = await this.pool.query<BillRow>(
      `INSERT INTO utility_bills (owner_subject, asset_id, year, positions, fee_changes)
       SELECT $1, id, $3, $4::jsonb, $5::jsonb FROM assets WHERE owner_subject = $1 AND id = $2
       ON CONFLICT DO NOTHING RETURNING ${fields}`,
      [subject, assetId, year, JSON.stringify(input.positions), JSON.stringify(input.feeChanges)]
    );
    if (result.rows[0]) return calculateBill(result.rows[0]);
    const asset = await this.pool.query("SELECT 1 FROM assets WHERE owner_subject = $1 AND id = $2", [subject, assetId]);
    return asset.rows.length ? "conflict" : "not-found";
  }

  async update(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<UtilityBill | null> {
    const result = await this.pool.query<BillRow>(
      `UPDATE utility_bills SET positions = $4::jsonb, fee_changes = $5::jsonb
       WHERE owner_subject = $1 AND asset_id = $2 AND year = $3 RETURNING ${fields}`,
      [subject, assetId, year, JSON.stringify(input.positions), JSON.stringify(input.feeChanges)]
    );
    return result.rows[0] ? calculateBill(result.rows[0]) : null;
  }
}
