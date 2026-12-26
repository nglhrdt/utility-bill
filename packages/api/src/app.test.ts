import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import type { ClientConfig } from "@utility-bill/shared";
import { errors as joseErrors } from "jose";
import { Pool } from "pg";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { createPostgresDataAccess } from "./postgres-repositories.js";
import { UserStore } from "./user-store.js";

function setup(client?: { clientConfig: ClientConfig; clientDirectory: string }) {
  const pool = new Pool();
  const query = vi.spyOn(pool, "query").mockResolvedValue({ rows: [] } as never);
  const auth = new AuthService("https://issuer.example", "client");
  const identity = { sub: "user", name: "User", email: null };
  const verify = vi.spyOn(auth, "verifyBearerToken").mockResolvedValue(identity);
  const users = new UserStore(pool);
  const upsert = vi.spyOn(users, "upsertUser").mockResolvedValue();
  const app = createApp(auth, users, createPostgresDataAccess(pool), "http://localhost:5173", {
    clientId: "public-client",
    authorizationUrl: "https://login.example/authorize",
    tokenUrl: "https://login.example/token"
  }, client);
  return { app, query, verify, upsert, identity };
}

describe("API routes", () => {
  it("serves the public health endpoint", async () => {
    const { app, query, verify } = setup();
    const response = await request(app).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
    expect(query).toHaveBeenCalledWith("SELECT 1");
    expect(verify).not.toHaveBeenCalled();
  });

  it("returns and stores the authenticated user", async () => {
    const { app, verify, upsert, identity } = setup();
    const response = await request(app).get("/api/me").set("Authorization", "Bearer valid");
    expect(response.status).toBe(200);
    expect(response.body).toEqual(identity);
    expect(verify).toHaveBeenCalledWith("valid");
    expect(upsert).toHaveBeenCalledWith(identity);
  });

  it("rejects missing and invalid credentials without storing a user", async () => {
    const { app, verify, upsert } = setup();
    expect((await request(app).get("/api/me")).status).toBe(401);
    verify.mockRejectedValueOnce(new joseErrors.JWSSignatureVerificationFailed());
    expect((await request(app).get("/api/me").set("Authorization", "Bearer invalid")).status).toBe(401);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("keeps the not-found response for unknown endpoints", async () => {
    const { app } = setup();
    const response = await request(app).get("/api/unknown");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("serves runtime client configuration safely without caching", async () => {
    const config = {
      oidcIssuer: "https://issuer.example/</script>",
      oidcClientId: "public-client"
    };
    const { app, verify } = setup({ clientConfig: config, clientDirectory: "/nonexistent" });
    const response = await request(app).get("/api/config.js");
    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["content-type"]).toMatch(/javascript/);
    expect(response.text).not.toContain("</script>");
    const context = { window: {} };
    runInNewContext(response.text, context);
    expect(context.window).toEqual({ __UTILITY_BILL_CONFIG__: config });
    expect(verify).not.toHaveBeenCalled();
  });

  it("serves the client and SPA routes without masking API or missing asset errors", async () => {
    const clientDirectory = await mkdtemp(join(tmpdir(), "utility-bill-client-"));
    try {
      await writeFile(join(clientDirectory, "index.html"), "<html>client</html>");
      await writeFile(join(clientDirectory, "app.js"), "client script");
      const { app } = setup({
        clientDirectory,
        clientConfig: { oidcIssuer: "https://issuer.example/", oidcClientId: "client" }
      });
      expect((await request(app).get("/").set("Accept", "text/html")).text).toBe("<html>client</html>");
      expect((await request(app).get("/callback").set("Accept", "text/html")).text).toBe("<html>client</html>");
      expect((await request(app).get("/app.js")).text).toBe("client script");
      expect((await request(app).get("/missing.js").set("Accept", "*/*")).status).toBe(404);
      expect((await request(app).get("/api/missing").set("Accept", "text/html")).status).toBe(404);
      expect((await request(app).post("/callback").set("Accept", "text/html")).status).toBe(404);
    } finally {
      await rm(clientDirectory, { recursive: true, force: true });
    }
  });

  it("serves interactive documentation and its local OpenAPI specification without authentication", async () => {
    const { app, verify } = setup();
    const page = await request(app).get("/api/docs/");
    expect(page.status).toBe(200);
    expect(page.text).toContain("swagger-ui-init.js");

    const config = await request(app).get("/api/docs/swagger-ui-init.js");
    expect(config.status).toBe(200);
    expect(config.text).toContain('"swaggerUrl": "./openapi.yaml"');
    expect(config.text).toContain('"validatorUrl": null');
    expect(config.text).toContain('"persistAuthorization": false');
    expect(config.text).toContain('"clientId": "public-client"');
    expect(config.text).toContain('"usePkceWithAuthorizationCodeGrant": true');
    expect(config.text).not.toContain("clientSecret");

    const spec = await request(app).get("/api/docs/openapi.yaml");
    expect(spec.status).toBe(200);
    expect(spec.headers["content-type"]).toMatch(/application\/yaml/);
    const document = parse(spec.text);
    expect(document.components.securitySchemes.authentik.flows.authorizationCode).toMatchObject({
      authorizationUrl: "https://login.example/authorize",
      tokenUrl: "https://login.example/token"
    });
    expect(Object.keys(document.components.securitySchemes)).toEqual(["authentik"]);
    for (const [path, method] of [["/api/me", "get"], ["/api/me/address", "put"], ["/api/users", "get"], ["/api/users", "post"], ["/api/assets", "get"], ["/api/assets", "post"], ["/api/utility-bills/{assetId}", "get"], ["/api/utility-bills/{assetId}/{year}", "post"], ["/api/utility-bills/{assetId}/{year}", "put"]]) {
      expect(document.paths[path][method].security).toEqual([{ authentik: ["openid", "profile", "email"] }]);
    }
    expect((await request(app).get("/api/docs/oauth2-redirect.html")).status).toBe(200);
    expect(verify).not.toHaveBeenCalled();
  });
});
