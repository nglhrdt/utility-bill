import type { Response } from "express";
import { z } from "zod";
import type { AuthService, VerifiedIdentity } from "../auth.js";
import { error } from "../http-errors.js";
import type { UserRepository } from "../repositories.js";
import type { StatementService } from "../statement-service.js";
import type { UtilityBillService } from "../utility-bill-service.js";
import { createAuthenticatedRouter } from "./authenticated.js";
import { sendStatementFailure } from "./statement-failure.js";

const amount = z.number().int().min(0).max(100_000_000);
const subPositionSchema = z.strictObject({
  category: z.string().trim().min(1).max(100),
  amountCents: amount
});
const uniqueCategories = (positions: { category: string }[]) => {
  const names = positions.map((position) => position.category.toLocaleLowerCase("en-US"));
  return new Set(names).size === names.length;
};
const billSchema = z.strictObject({
  positions: z.array(z.strictObject({
    category: z.string().trim().min(1).max(100),
    amountCents: amount,
    nonAllocable: z.boolean().optional(),
    subPositions: z.array(subPositionSchema).max(100).optional()
  }).refine(({ amountCents, subPositions = [] }) =>
    uniqueCategories(subPositions) && subPositions.reduce((sum, item) => sum + item.amountCents, 0) <= amountCents
  )).max(100)
}).refine(({ positions }) => uniqueCategories(positions.filter((position) => !position.nonAllocable)) &&
  uniqueCategories(positions.filter((position) => position.nonAllocable)));

const assetIdSchema = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().positive().max(2147483647));
const yearSchema = z.string().regex(/^\d{4}$/).transform(Number).pipe(z.number().int().min(1900).max(9999));

export function createUtilityBillsRouter(auth: AuthService, users: UserRepository, bills: UtilityBillService, statements: StatementService) {
  const router = createAuthenticatedRouter(auth, users);

  router.get("/:assetId/:year/pdf", async (req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    const assetId = assetIdSchema.safeParse(req.params.assetId);
    const year = yearSchema.safeParse(req.params.year);
    if (!assetId.success || !year.success) {
      res.status(400).json(error("INVALID_INPUT", "Invalid asset ID or year"));
      return;
    }
    const result = await statements.create(res.locals.identity.sub, assetId.data, year.data);
    if ("failure" in result) {
      sendStatementFailure(res, result);
      return;
    }
    res.attachment(result.filename).set("Cache-Control", "no-store").send(result.content);
  });

  router.post("/:assetId/:year/paperless", async (req, res: Response<unknown, { identity: VerifiedIdentity; accessToken: string }>) => {
    const assetId = assetIdSchema.safeParse(req.params.assetId);
    const year = yearSchema.safeParse(req.params.year);
    if (!assetId.success || !year.success) {
      res.status(400).json(error("INVALID_INPUT", "Invalid asset ID or year"));
      return;
    }
    const result = await statements.send(res.locals.identity.sub, res.locals.accessToken, assetId.data, year.data);
    if ("failure" in result) sendStatementFailure(res, result);
    else res.status(202).json(result);
  });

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
      res.status(400).json(error("INVALID_INPUT", "Invalid bill: use unique categories and valid amounts; sub-position amounts must not exceed their position"));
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
      res.status(400).json(error("INVALID_INPUT", "Invalid bill: use unique categories and valid amounts; sub-position amounts must not exceed their position"));
      return;
    }
    const result = await bills.update(res.locals.identity.sub, assetId.data, year.data, input.data);
    if (!result) res.status(404).json(error("NOT_FOUND", "Bill not found"));
    else res.json(result);
  });
  return router;
}
