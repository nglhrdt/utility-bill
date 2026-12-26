import type { Asset, CreateAsset, CreateUser, MonthlyFeeChange, SaveUtilityBill, UserListEntry } from "@utility-bill/shared";
import type { VerifiedIdentity } from "./auth.js";

export interface UserRepository {
  upsertUser(identity: VerifiedIdentity): Promise<void>;
  list(subject: string): Promise<UserListEntry[]>;
  create(subject: string, input: CreateUser): Promise<UserListEntry>;
  updatePostalAddress(subject: string, address: string): Promise<void>;
}

export interface AssetRepository {
  list(subject: string): Promise<Asset[]>;
  create(subject: string, input: CreateAsset): Promise<Asset | null>;
  updateFees(subject: string, assetId: number, feeChanges: MonthlyFeeChange[]): Promise<boolean>;
}

export type BillData = SaveUtilityBill & { assetId: number; year: number; feeChanges: MonthlyFeeChange[] };

export interface UtilityBillRepository {
  assetExists(subject: string, assetId: number): Promise<boolean>;
  list(subject: string, assetId: number): Promise<BillData[]>;
  create(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<BillData | null>;
  update(subject: string, assetId: number, year: number, input: SaveUtilityBill): Promise<BillData | null>;
}

export interface DataAccess {
  assets: AssetRepository;
  utilityBills: UtilityBillRepository;
  checkHealth(): Promise<void>;
}
