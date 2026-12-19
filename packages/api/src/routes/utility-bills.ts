import type { Response } from "express";
import { z } from "zod";
import type { AuthService, VerifiedIdentity } from "../auth.js";
import { error } from "../http-errors.js";
import type { UserStore } from "../user-store.js";
import type { UtilityBillService } from "../utility-bill-service.js";
import { createAuthenticatedRouter } from "./authenticated.js";

const amount = z.number().int().min(0).max(100_000_000);
const billSchema = z.strictObject({
  positions: z.array(z.strictObject({
    category: z.string().trim().min(1).max(100),
    amountCents: amount
  })).max(100),
  feeChanges: z.array(z.strictObject({
    month: z.number().int().min(1).max(12),
    amountCents: amount
  })).min(1).max(12)
}).refine(({ positions, feeChanges }) => {
  const names = positions.map((position) => position.category.toLocaleLowerCase("en-US"));
  const months = feeChanges.map((fee) => fee.month);
  return new Set(names).size === names.length && months[0] === 1 &&
    months.every((month, index) => index === 0 || month > months[index - 1]);
});

const assetIdSchema = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().positive().max(2147483647));
const yearSchema = z.string().regex(/^\d{4}$/).transform(Number).pipe(z.number().int().min(1900).max(9999));

export function createUtilityBillsRouter(auth: AuthService, users: UserStore, bills: UtilityBillService) {
  const router = createAuthenticatedRouter(auth, users);

  router.get("/:assetId", async (req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    const assetId = assetIdSchema.safeParse(req.params.assetId);
    if (!assetId.success) {
      res.status(400).json(error("INVALID_INPUT", "Invalid asset ID"));
      return;
    }
    const result = await bills.list(res.locals.identity.sub, assetId.data);
    if (!result) {
      res.status(404).json(error("NOT_FOUND", "Asset not found"));
      return;
    }
    res.json(result);
  });

  router.post("/:assetId/:year", async (req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    const assetId = assetIdSchema.safeParse(req.params.assetId);
    const year = yearSchema.safeParse(req.params.year);
    const input = billSchema.safeParse(req.body);
    if (!assetId.success || !year.success || !input.success) {
      res.status(400).json(error("INVALID_INPUT", "Invalid bill: use unique categories and ordered fee changes starting in January"));
      return;
    }
    const result = await bills.create(res.locals.identity.sub, assetId.data, year.data, input.data);
    if (result === "not-found") res.status(404).json(error("NOT_FOUND", "Asset not found"));
    else if (result === "conflict") res.status(409).json(error("CONFLICT", "A bill already exists for this asset and year"));
    else res.status(201).json(result);
  });

  router.put("/:assetId/:year", async (req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    const assetId = assetIdSchema.safeParse(req.params.assetId);
    const year = yearSchema.safeParse(req.params.year);
    const input = billSchema.safeParse(req.body);
    if (!assetId.success || !year.success || !input.success) {
      res.status(400).json(error("INVALID_INPUT", "Invalid bill: use unique categories and ordered fee changes starting in January"));
      return;
    }
    const result = await bills.update(res.locals.identity.sub, assetId.data, year.data, input.data);
    if (!result) res.status(404).json(error("NOT_FOUND", "Bill not found"));
    else res.json(result);
  });
  return router;
}
