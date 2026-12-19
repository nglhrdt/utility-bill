import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import type { Pool } from "pg";
import type { AuthService } from "./auth.js";
import type { SwaggerOAuthConfig } from "./config.js";
import { error } from "./http-errors.js";
import { AssetService } from "./asset-service.js";
import { createAssetsRouter } from "./routes/assets.js";
import { createDocsRouter } from "./routes/docs.js";
import { createHealthRouter } from "./routes/health.js";
import { createMeRouter } from "./routes/me.js";
import { createUsersRouter } from "./routes/users.js";
import { createUtilityBillsRouter } from "./routes/utility-bills.js";
import type { UserStore } from "./user-store.js";
import { UtilityBillService } from "./utility-bill-service.js";

export function createApp(auth: AuthService, users: UserStore, pool: Pool, corsOrigin: string, swaggerOAuth: SwaggerOAuthConfig) {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/docs", createDocsRouter(swaggerOAuth));
  app.use("/api/health", createHealthRouter(pool));
  app.use("/api/me", createMeRouter(auth, users));
  app.use("/api/users", createUsersRouter(auth, users));
  app.use("/api/assets", createAssetsRouter(auth, users, new AssetService(pool)));
  app.use("/api/utility-bills", createUtilityBillsRouter(auth, users, new UtilityBillService(pool)));

  app.use((_req, res) => {
    res.status(404).json(error("NOT_FOUND", "Endpoint not found"));
  });

  app.use((cause: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (cause instanceof SyntaxError && "status" in cause && cause.status === 400) {
      res.status(400).json(error("INVALID_INPUT", "Invalid JSON request body"));
      return;
    }
    if (cause instanceof Error && "status" in cause && cause.status === 413) {
      res.status(413).json(error("PAYLOAD_TOO_LARGE", "Request body is too large"));
      return;
    }
    console.error(cause);
    res.status(500).json(error("INTERNAL_ERROR", "An unexpected error occurred"));
  });

  return app;
}
