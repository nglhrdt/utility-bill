import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import type { Pool } from "pg";
import type { ApiError, ApiHealth, AuthenticatedUser } from "@utility-bill/shared";
import type { AuthService } from "./auth.js";
import type { UserStore } from "./user-store.js";

export function createApp(auth: AuthService, users: UserStore, pool: Pool, corsOrigin: string) {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", async (_req, res) => {
    await pool.query("SELECT 1");
    const body: ApiHealth = { status: "ok" };
    res.json(body);
  });

  app.get("/api/me", async (req, res, next) => {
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
      if (cause instanceof Error && /missing|invalid|expired|unexpected/i.test(cause.message)) {
        res.status(401).json(error("UNAUTHORIZED", "Invalid or expired access token"));
        return;
      }
      next(cause);
    }
  });

  app.use((_req, res) => {
    res.status(404).json(error("NOT_FOUND", "Endpoint not found"));
  });

  app.use((cause: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(cause);
    res.status(500).json(error("INTERNAL_ERROR", "An unexpected error occurred"));
  });

  return app;
}

function error(code: string, message: string): ApiError {
  return { error: { code, message } };
}
