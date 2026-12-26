import type { Response } from "express";
import { z } from "zod";
import type { AuthService, VerifiedIdentity } from "../auth.js";
import { error } from "../http-errors.js";
import type { UserRepository } from "../repositories.js";
import { createAuthenticatedRouter } from "./authenticated.js";

const createUserSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(254),
  postalAddress: z.string().trim().min(1).max(2000)
});

export function createUsersRouter(auth: AuthService, users: UserRepository) {
  const router = createAuthenticatedRouter(auth, users);

  router.get("/", async (_req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    res.json(await users.list(res.locals.identity.sub));
  });

  router.post("/", async (req, res: Response<unknown, { identity: VerifiedIdentity }>) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(error("INVALID_INPUT", "Name, email, and postal address are required"));
      return;
    }
    res.status(201).json(await users.create(res.locals.identity.sub, parsed.data));
  });

  return router;
}
