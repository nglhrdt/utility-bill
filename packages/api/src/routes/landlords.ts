import { Router } from "express";
import { z } from "zod";
import type { AuthService } from "../auth.js";
import { error, isInvalidToken } from "../http-errors.js";
import type { LandlordService } from "../landlord-service.js";

const createLandlordSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(254),
  postalAddress: z.string().trim().min(1).max(2000)
});

export function createLandlordsRouter(auth: AuthService, landlords: LandlordService) {
  const router = Router();

  router.use(async (req, res, next) => {
    const authorization = req.header("authorization");
    if (!authorization?.startsWith("Bearer ")) {
      res.status(401).json(error("UNAUTHORIZED", "Authentication required"));
      return;
    }
    try {
      await auth.verifyBearerToken(authorization.slice("Bearer ".length));
      next();
    } catch (cause) {
      if (isInvalidToken(cause)) {
        res.status(401).json(error("UNAUTHORIZED", "Invalid or expired access token"));
        return;
      }
      next(cause);
    }
  });

  router.get("/", async (_req, res) => {
    res.json(await landlords.list());
  });

  router.post("/", async (req, res) => {
    const parsed = createLandlordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(error("INVALID_INPUT", "Name, a valid email, and postal address are required"));
      return;
    }
    res.status(201).json(await landlords.create(parsed.data));
  });

  return router;
}
