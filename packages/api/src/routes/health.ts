import { Router } from "express";
import type { ApiHealth } from "@utility-bill/shared";
import type { Pool } from "pg";

export function createHealthRouter(pool: Pool) {
  const router = Router();

  router.get("/", async (_req, res) => {
    await pool.query("SELECT 1");
    const body: ApiHealth = { status: "ok" };
    res.json(body);
  });

  return router;
}
