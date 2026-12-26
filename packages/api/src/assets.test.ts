import { errors as joseErrors } from "jose";
import { Pool } from "pg";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { createPostgresDataAccess } from "./postgres-repositories.js";
import { UserStore } from "./user-store.js";

function setup() {
  const pool = new Pool();
  const query = vi.spyOn(pool, "query").mockResolvedValue({ rows: [] } as never);
  const auth = new AuthService("https://issuer.example", "client");
  const verify = vi.spyOn(auth, "verifyBearerToken").mockResolvedValue({ sub: "alice", name: "Alice", email: null });
  const users = new UserStore(pool);
  vi.spyOn(users, "upsertUser").mockResolvedValue();
  const app = createApp(auth, users, createPostgresDataAccess(pool), "http://localhost:5173", {
    clientId: "public-client",
    authorizationUrl: "https://issuer.example/authorize",
    tokenUrl: "https://issuer.example/token"
  });
  return { app, query, verify };
}

const valid = { type: "house", postalAddress: "1 Main St", landlordId: null, tenantId: 7 };
const asset = { id: 1, ...valid, landlordName: "Alice", tenantName: "Bob", feeChanges: [] };

describe("private assets API", () => {
  it("requires authentication for listing and creation", async () => {
    const { app, query, verify } = setup();
    expect((await request(app).get("/api/assets")).status).toBe(401);
    expect((await request(app).post("/api/assets").send(valid)).status).toBe(401);
    verify.mockRejectedValueOnce(new joseErrors.JWSSignatureVerificationFailed());
    expect((await request(app).get("/api/assets").set("Authorization", "Bearer invalid")).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("lists assets for the verified user", async () => {
    const { app, query } = setup();
    query.mockResolvedValueOnce({ rows: [asset] } as never);
    const response = await request(app).get("/api/assets").set("Authorization", "Bearer valid");
    expect(response.status).toBe(200);
    expect(response.body).toEqual([asset]);
    expect(query.mock.calls[0][1]).toEqual(["alice"]);
  });

  it("creates an asset for the verified user and trims its address", async () => {
    const { app, query } = setup();
    query.mockResolvedValueOnce({ rows: [asset] } as never);
    const response = await request(app).post("/api/assets").set("Authorization", "Bearer valid")
      .send({ ...valid, postalAddress: " 1 Main St " });
    expect(response.status).toBe(201);
    expect(response.body).toEqual(asset);
    expect(query.mock.calls[0][1]).toEqual(["alice", "house", "1 Main St", null, 7]);
  });

  it.each([
    { ...valid, type: "garage" },
    { ...valid, postalAddress: " " },
    { ...valid, postalAddress: "x".repeat(2001) },
    { ...valid, landlordId: null, tenantId: null },
    { ...valid, landlordId: 7, tenantId: 7 },
    { ...valid, tenantId: -1 },
    { ...valid, tenantId: 2147483648 },
    { ...valid, owner: "bob" },
    { type: "apartment", postalAddress: "address", landlordId: null }
  ])("rejects malformed or duplicate participant input", async (input) => {
    const { app, query } = setup();
    const response = await request(app).post("/api/assets").set("Authorization", "Bearer valid").send(input);
    expect(response.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects participants outside the caller's user list", async () => {
    const { app } = setup();
    const response = await request(app).post("/api/assets").set("Authorization", "Bearer valid").send(valid);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_INPUT");
  });

  it("saves fee history only for the authenticated owner's asset", async () => {
    const { app, query } = setup();
    const feeChanges = [{ year: 2024, month: 12, amountCents: 1000 }, { year: 2025, month: 7, amountCents: 1500 }];
    expect((await request(app).put("/api/assets/1/fees").send({ feeChanges })).status).toBe(401);
    query.mockResolvedValueOnce({ rows: [{ id: 1 }] } as never);
    expect((await request(app).put("/api/assets/1/fees").set("Authorization", "Bearer " + "valid").send({ feeChanges })).status).toBe(204);
    expect(query.mock.calls[0][1]).toEqual(["alice", 1, JSON.stringify(feeChanges)]);
    expect((await request(app).put("/api/assets/1/fees").set("Authorization", "Bearer " + "valid").send({ feeChanges: [] })).status).toBe(404);
  });

  it.each([
    [[{ year: 2025, month: 0, amountCents: 1 }]],
    [[{ year: 2025, month: 1, amountCents: -1 }]],
    [[{ year: 2025, month: 1, amountCents: 1.5 }]],
    [[{ year: 2025, month: 1, amountCents: 1 }, { year: 2025, month: 1, amountCents: 2 }]],
    [[{ year: 2026, month: 1, amountCents: 1 }, { year: 2025, month: 12, amountCents: 2 }]]
  ])("rejects invalid fee history", async (feeChanges) => {
    const { app, query } = setup();
    expect((await request(app).put("/api/assets/1/fees").set("Authorization", "Bearer " + "valid").send({ feeChanges })).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
});
