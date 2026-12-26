import type { Response } from "express";
import { z } from "zod";
import type { AuthService, VerifiedIdentity } from "../auth.js";
import { error } from "../http-errors.js";
import type { UserRepository } from "../repositories.js";
import { createAuthenticatedRouter } from "./authenticated.js";

export function createMeRouter(auth: AuthService, users: UserRepository) {
  const router = createAuthenticatedRouter(auth, users);

  router.get("/", (_req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    res.json(res.locals.identity);
  });

  router.put("/address", async (req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    const parsed = z.strictObject({
      postalAddress: z.string().trim().min(1).max(2000)
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(error("INVALID_INPUT", "A postal address is required"));
      return;
    }
    await users.updatePostalAddress(res.locals.identity.sub, parsed.data.postalAddress);
    res.status(204).end();
  });

  return router;
}
