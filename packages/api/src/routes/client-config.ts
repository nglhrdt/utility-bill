import { Router } from "express";
import type { ClientConfig } from "@utility-bill/shared";

export function createClientConfigRouter(config: ClientConfig) {
  const router = Router();
  router.get("/", (_req, res) => {
    const json = JSON.stringify(config).replaceAll("<", "\\u003c");
    res.set("Cache-Control", "no-store").type("application/javascript")
      .send(`window.__UTILITY_BILL_CONFIG__ = ${json};\n`);
  });
  return router;
}
