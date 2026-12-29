import type { Response } from "express";
import { z } from "zod";
import type { AssetService } from "../asset-service.js";
import type { AuthService, VerifiedIdentity } from "../auth.js";
import { error } from "../http-errors.js";
import type { UserRepository } from "../repositories.js";
import type { StatementService } from "../statement-service.js";
import { createAuthenticatedRouter } from "./authenticated.js";

const userId = z.number().int().positive().max(2147483647).nullable();
const createAssetSchema = z.strictObject({
  type: z.enum(["house", "apartment"]),
  postalAddress: z.string().trim().min(1).max(2000),
  landlordId: userId,
  tenantId: userId
}).refine((asset) => asset.landlordId !== asset.tenantId);
const assetIdSchema = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(2147483647));
const feesSchema = z.strictObject({
  feeChanges: z.array(z.strictObject({
    year: z.number().int().min(1900).max(9999),
    month: z.number().int().min(1).max(12),
    amountCents: z.number().int().min(0).max(100_000_000)
  })).max(1200)
}).refine(({ feeChanges }) => feeChanges.every((fee, index) => {
  const previous = feeChanges[index - 1];
  return !previous || fee.year * 12 + fee.month > previous.year * 12 + previous.month;
}));

export function createAssetsRouter(auth: AuthService, users: UserRepository, assets: AssetService, statements: StatementService) {
  const router = createAuthenticatedRouter(auth, users);

  router.get("/:assetId/documents", async (req, res: Response<unknown, { identity: VerifiedIdentity; accessToken: string }>) => {
    const assetId = assetIdSchema.safeParse(req.params.assetId);
    if (!assetId.success) {
      res.status(400).json(error("INVALID_INPUT", "Invalid asset ID"));
      return;
    }
    const documents = await statements.documents(res.locals.identity.sub, res.locals.accessToken, assetId.data);
    if (!documents) {
      res.status(404).json(error("NOT_FOUND", "Asset not found"));
      return;
    }
    res.json(documents);
  });

  router.get("/", async (_req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    res.json(await assets.list(res.locals.identity.sub));
  });

  router.post("/", async (req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    const parsed = createAssetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(error("INVALID_INPUT", "A type, postal address, and distinct landlord and tenant are required"));
      return;
    }
    const asset = await assets.create(res.locals.identity.sub, parsed.data);
    if (!asset) {
      res.status(400).json(error("INVALID_INPUT", "Landlord and tenant must be in your user list"));
      return;
    }
    res.status(201).json(asset);
  });

  router.put("/:assetId/fees", async (req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    const assetId = assetIdSchema.safeParse(req.params.assetId);
    const input = feesSchema.safeParse(req.body);
    if (!assetId.success || !input.success) {
      res.status(400).json(error("INVALID_INPUT", "Use valid, ordered fee changes with unique months"));
      return;
    }
    if (!await assets.updateFees(res.locals.identity.sub, assetId.data, input.data.feeChanges)) {
      res.status(404).json(error("NOT_FOUND", "Asset not found"));
      return;
    }
    res.status(204).end();
  });

  return router;
}
