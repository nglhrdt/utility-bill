import type { Asset, CreateAsset, MonthlyFeeChange } from "@utility-bill/shared";
import type { AssetRepository } from "./repositories.js";

export class AssetService {
  constructor(private readonly assets: AssetRepository) {}

  list(subject: string): Promise<Asset[]> {
    return this.assets.list(subject);
  }

  updateFees(subject: string, assetId: number, feeChanges: MonthlyFeeChange[]): Promise<boolean> {
    return this.assets.updateFees(subject, assetId, feeChanges);
  }

  create(subject: string, input: CreateAsset): Promise<Asset | null> {
    return this.assets.create(subject, input);
  }
}
