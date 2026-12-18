import { Router } from "express";
import type { AuthenticatedUser } from "@utility-bill/shared";
import type { AuthService } from "../auth.js";
import { error, isInvalidToken } from "../http-errors.js";
import type { UserStore } from "../user-store.js";

export function createMeRouter(auth: AuthService, users: UserStore) {
  const router = Router();

  router.get("/", async (req, res, next) => {
    try {
      const authorization = req.header("authorization");
      if (!authorization?.startsWith("Bearer ")) {
        res.status(401).json(error("UNAUTHORIZED", "Authentication required"));
        return;
      }
      const identity = await auth.verifyBearerToken(authorization.slice("Bearer ".length));
      await users.upsertUser(identity);
      const body: AuthenticatedUser = identity;
      res.json(body);
    } catch (cause) {
      if (isInvalidToken(cause)) {
        res.status(401).json(error("UNAUTHORIZED", "Invalid or expired access token"));
        return;
      }
      next(cause);
    }
  });

  return router;
}
