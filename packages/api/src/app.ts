import { join } from "node:path";
import type { ClientConfig } from "@utility-bill/shared";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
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
import type { DataAccess, UserRepository } from "./repositories.js";
import { UtilityBillService } from "./utility-bill-service.js";
import { createClientConfigRouter } from "./routes/client-config.js";

export function createApp(auth: AuthService, users: UserRepository, data: DataAccess, corsOrigin: string, swaggerOAuth: SwaggerOAuthConfig, client?: { clientConfig: ClientConfig; clientDirectory: string }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(express.json({ limit: "100kb" }));

  if (client) app.use("/api/config.js", createClientConfigRouter(client.clientConfig));
  app.use("/api/docs", createDocsRouter(swaggerOAuth));
  app.use("/api/health", createHealthRouter(() => data.checkHealth()));
  app.use("/api/me", createMeRouter(auth, users));
  app.use("/api/users", createUsersRouter(auth, users));
  app.use("/api/assets", createAssetsRouter(auth, users, new AssetService(data.assets)));
  app.use("/api/utility-bills", createUtilityBillsRouter(auth, users, new UtilityBillService(data.utilityBills)));

  if (client) {
    app.use(express.static(client.clientDirectory, { index: false }));
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path === "/api" || req.path.startsWith("/api/") || !req.headers.accept?.includes("text/html")) {
        return next();
      }
      res.sendFile(join(client.clientDirectory, "index.html"));
    });
  }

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
