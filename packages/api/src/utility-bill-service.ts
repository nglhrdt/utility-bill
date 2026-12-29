import type { SaveUtilityBill, UtilityBill } from "@utility-bill/shared";
import type { BillData, UtilityBillRepository } from "./repositories.js";

export function monthlyFees(feeChanges: BillData["feeChanges"], year: number): number[] {
  let currentFee = 0;
  return Array.from({ length: 12 }, (_, index) => {
    for (const change of feeChanges) {
      if (change.year < year || (change.year === year && change.month <= index + 1)) currentFee = change.amountCents;
    }
    return currentFee;
  });
}

export function calculateBill(bill: BillData): UtilityBill {
  const allocableCents = bill.positions.reduce((sum, position) => sum + (position.nonAllocable ? 0 : position.amountCents), 0);
  const nonAllocableCents = bill.positions.reduce((sum, position) => sum + (position.nonAllocable ? position.amountCents : 0), 0);
  const totalCents = allocableCents + nonAllocableCents;
  const paidCents = monthlyFees(bill.feeChanges, bill.year).reduce((sum, fee) => sum + fee, 0);
  const { feeChanges: _feeChanges, ...result } = bill;
  return { ...result, allocableCents, nonAllocableCents, totalCents, paidCents, balanceCents: allocableCents - paidCents };
}

export class UtilityBillService {
  constructor(private readonly bills: UtilityBillRepository) {}

  async list(subject: string, assetId: number): Promise<UtilityBill[] | null> {
    if (!await this.bills.assetExists(subject, assetId)) return null;
    return (await this.bills.list(subject, assetId)).map(calculateBill);
  }

  async create(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<UtilityBill | "not-found" | "conflict"> {
    const result = await this.bills.create(subject, assetId, year, input);
    if (result) return calculateBill(result);
    return await this.bills.assetExists(subject, assetId) ? "conflict" : "not-found";
  }

  async update(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<UtilityBill | null> {
    const result = await this.bills.update(subject, assetId, year, input);
    return result ? calculateBill(result) : null;
  }
}
