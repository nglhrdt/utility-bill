import { Router } from "express";
import type { AuthService } from "../auth.js";
import { error, isInvalidToken } from "../http-errors.js";
import type { UserRepository } from "../repositories.js";

export function createAuthenticatedRouter(auth: AuthService, users: UserRepository) {
  const router = Router();

  router.use(async (req, res, next) => {
    try {
      const authorization = req.header("authorization");
      if (!authorization?.startsWith("Bearer ")) {
        res.status(401).json(error("UNAUTHORIZED", "Authentication required"));
        return;
      }
      const accessToken = authorization.slice("Bearer ".length);
      const identity = await auth.verifyBearerToken(accessToken);
      await users.upsertUser(identity);
      res.locals.identity = identity;
      res.locals.accessToken = accessToken;
      next();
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
