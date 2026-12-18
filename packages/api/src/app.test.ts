import { errors as joseErrors } from "jose";
import { Pool } from "pg";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { UserStore } from "./user-store.js";

function setup() {
  const pool = new Pool();
  const query = vi.spyOn(pool, "query").mockResolvedValue({ rows: [] } as never);
  const auth = new AuthService("https://issuer.example", "client");
  const identity = { sub: "user", name: "User", email: null };
  const verify = vi.spyOn(auth, "verifyBearerToken").mockResolvedValue(identity);
  const users = new UserStore(pool);
  const upsert = vi.spyOn(users, "upsertUser").mockResolvedValue();
  const app = createApp(auth, users, pool, "http://localhost:5173");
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
});
