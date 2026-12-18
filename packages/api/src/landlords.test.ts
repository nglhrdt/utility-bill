import { Pool } from "pg";
import { errors as joseErrors } from "jose";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { LandlordService } from "./landlord-service.js";
import { UserStore } from "./user-store.js";

function setup() {
  const pool = new Pool();
  const query = vi.spyOn(pool, "query");
  const auth = new AuthService("https://issuer.example", "client");
  const verify = vi.spyOn(auth, "verifyBearerToken").mockResolvedValue({
    sub: "user", name: "User", email: null
  });
  const app = createApp(auth, new UserStore(pool), pool, "http://localhost:5173", {
    clientId: "public-client",
    authorizationUrl: "https://issuer.example/authorize",
    tokenUrl: "https://issuer.example/token"
  });
  return { app, query, verify, pool };
}

describe("landlord API", () => {
  it("requires a valid bearer token for listing and creation", async () => {
    const { app, query, verify } = setup();
    expect((await request(app).get("/api/landlords")).status).toBe(401);
    verify.mockRejectedValueOnce(new joseErrors.JWSSignatureVerificationFailed());
    expect((await request(app).post("/api/landlords").set("Authorization", "Bearer bad").send({})).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("lists persisted landlords", async () => {
    const { app, query } = setup();
    const landlords = [{ id: 1, name: "Ada", email: "ada@example.com", postalAddress: "1 Main St" }];
    query.mockResolvedValueOnce({ rows: landlords } as never);
    const response = await request(app).get("/api/landlords").set("Authorization", "Bearer valid");
    expect(response.status).toBe(200);
    expect(response.body).toEqual(landlords);
  });

  it("validates and trims input before creating a landlord", async () => {
    const { app, query } = setup();
    const saved = { id: 7, name: "Ada", email: "ada@example.com", postalAddress: "1 Main St\nTown" };
    query.mockResolvedValueOnce({ rows: [saved] } as never);
    const response = await request(app).post("/api/landlords").set("Authorization", "Bearer valid")
      .send({ name: " Ada ", email: " ada@example.com ", postalAddress: " 1 Main St\nTown " });
    expect(response.status).toBe(201);
    expect(response.body).toEqual(saved);
    expect(query.mock.calls[0][1]).toEqual(["Ada", "ada@example.com", "1 Main St\nTown"]);
  });

  it.each([
    { name: " ", email: "ada@example.com", postalAddress: "Address" },
    { name: "Ada", email: "invalid", postalAddress: "Address" },
    { name: "Ada", email: "ada@example.com", postalAddress: " " },
    { name: "Ada", email: "ada@example.com", postalAddress: "Address", extra: true }
  ])("rejects invalid input", async (input) => {
    const { app, query } = setup();
    const response = await request(app).post("/api/landlords").set("Authorization", "Bearer valid").send(input);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_INPUT");
    expect(query).not.toHaveBeenCalled();
  });

  it("reports malformed JSON and database errors", async () => {
    const { app, query } = setup();
    const malformed = await request(app).post("/api/landlords").set("Content-Type", "application/json").send("{");
    expect(malformed.status).toBe(400);
    query.mockRejectedValueOnce(new Error("database unavailable") as never);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await request(app).get("/api/landlords").set("Authorization", "Bearer valid");
      expect(response.status).toBe(500);
      expect(response.body.error.message).not.toContain("database");
    } finally {
      log.mockRestore();
    }
  });
});

describe("LandlordService", () => {
  it("returns rows from the database", async () => {
    const { pool, query } = setup();
    query.mockResolvedValueOnce({ rows: [] } as never);
    await expect(new LandlordService(pool).list()).resolves.toEqual([]);
    expect(query).toHaveBeenCalledOnce();
  });
});
