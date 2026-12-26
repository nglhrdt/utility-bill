import { Router } from "express";
import type { ApiHealth } from "@utility-bill/shared";

export function createHealthRouter(checkHealth: () => Promise<void>) {
  const router = Router();

  router.get("/", async (_req, res) => {
    await checkHealth();
    const body: ApiHealth = { status: "ok" };
    res.json(body);
  });

  return router;
}
