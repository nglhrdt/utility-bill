import type { Response } from "express";
import { z } from "zod";
import type { AssetService } from "../asset-service.js";
import type { AuthService, VerifiedIdentity } from "../auth.js";
import { error } from "../http-errors.js";
import type { UserStore } from "../user-store.js";
import { createAuthenticatedRouter } from "./authenticated.js";

const userId = z.number().int().positive().max(2147483647).nullable();
const createAssetSchema = z.strictObject({
  type: z.enum(["house", "apartment"]),
  postalAddress: z.string().trim().min(1).max(2000),
  landlordId: userId,
  tenantId: userId
}).refine((asset) => asset.landlordId !== asset.tenantId);

export function createAssetsRouter(auth: AuthService, users: UserStore, assets: AssetService) {
  const router = createAuthenticatedRouter(auth, users);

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

  return router;
}
