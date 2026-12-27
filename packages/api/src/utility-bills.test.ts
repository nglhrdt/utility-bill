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
  vi.spyOn(auth, "verifyBearerToken").mockResolvedValue({ sub: "alice", name: "Alice", email: null });
  const users = new UserStore(pool);
  vi.spyOn(users, "upsertUser").mockResolvedValue();
  const app = createApp(auth, users, createPostgresDataAccess(pool), "http://localhost:5173", {
    clientId: "client", authorizationUrl: "https://issuer.example/authorize", tokenUrl: "https://issuer.example/token"
  });
  return { app, query };
}

const input = {
  positions: [{ category: "Water", amountCents: 50001 }, { category: "Heating", amountCents: 100000 }]
};
const row = { assetId: 7, year: 2025, ...input, feeChanges: [{ year: 2024, month: 3, amountCents: 10000 }, { year: 2025, month: 7, amountCents: 15000 }, { year: 2026, month: 1, amountCents: 50000 }] };
const path = "/api/utility-bills/7/2025";

describe("utility bill API", () => {
  it("requires authentication", async () => {
    const { app, query } = setup();
    expect((await request(app).get("/api/utility-bills/7")).status).toBe(401);
    expect((await request(app).post(path).send(input)).status).toBe(401);
    expect((await request(app).put(path).send(input)).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("creates a bill and calculates fee changes and balance in cents", async () => {
    const { app, query } = setup();
    query.mockResolvedValueOnce({ rows: [row] } as never);
    const response = await request(app).post(path).set("Authorization", "Bearer valid").send(input);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ assetId: 7, year: 2025, ...input, allocableCents: 150001, nonAllocableCents: 0, totalCents: 150001, paidCents: 150000, balanceCents: 1 });
    expect(query.mock.calls[0][1]).toEqual(["alice", 7, 2025, JSON.stringify(input.positions)]);
  });

  it("persists both cost types and excludes non-allocable costs from the tenant balance", async () => {
    const { app, query } = setup();
    const mixed = { positions: [
      { category: "Water", amountCents: 50001 },
      { category: "water", amountCents: 12000, nonAllocable: true, subPositions: [{ category: "Repair", amountCents: 10000 }] }
    ] };
    query.mockResolvedValueOnce({ rows: [{ ...row, ...mixed }] } as never);
    const response = await request(app).post(path).set("Authorization", "Bearer " + "valid").send(mixed);
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ ...mixed, allocableCents: 50001, nonAllocableCents: 12000, totalCents: 62001, paidCents: 150000, balanceCents: -99999 });
    expect(query.mock.calls[0][1]).toEqual(["alice", 7, 2025, JSON.stringify(mixed.positions)]);
  });

  it("round-trips sub-positions without counting them twice", async () => {
    const { app, query } = setup();
    const split = { positions: [{ category: "Water", amountCents: 50001, subPositions: [
      { category: "Cold", amountCents: 30000 }, { category: "Warm", amountCents: 20001 }
    ] }] };
    query.mockResolvedValueOnce({ rows: [{ ...row, ...split }] } as never);
    const response = await request(app).post(path).set("Authorization", "Bearer " + "valid").send(split);
    expect(response.status).toBe(201);
    expect(response.body.positions).toEqual(split.positions);
    expect(response.body.totalCents).toBe(50001);
    expect(query.mock.calls[0][1]).toEqual(["alice", 7, 2025, JSON.stringify(split.positions)]);
  });

  it("counts months before the first fee as zero and ignores later years", async () => {
    const { app, query } = setup();
    query.mockResolvedValueOnce({ rows: [{ ...row, feeChanges: [{ year: 2025, month: 7, amountCents: 1000 }, { year: 2026, month: 1, amountCents: 2000 }] }] } as never);
    const response = await request(app).post(path).set("Authorization", "Bearer " + "valid").send(input);
    expect(response.body.paidCents).toBe(6000);
  });

  it("lists and updates only the authenticated user's bill", async () => {
    const { app, query } = setup();
    query.mockResolvedValueOnce({ rows: [{}] } as never).mockResolvedValueOnce({ rows: [row] } as never);
    const list = await request(app).get("/api/utility-bills/7").set("Authorization", "Bearer valid");
    expect(list.status).toBe(200);
    expect(list.body[0].balanceCents).toBe(1);
    expect(query.mock.calls[0][1]).toEqual(["alice", 7]);
    expect(query.mock.calls[1][1]).toEqual(["alice", 7]);
    query.mockResolvedValueOnce({ rows: [row] } as never);
    expect((await request(app).put(path).set("Authorization", "Bearer valid").send(input)).status).toBe(200);
    expect(query.mock.calls[2][1]).toEqual(["alice", 7, 2025, JSON.stringify(input.positions)]);
  });

  it("distinguishes missing assets, missing bills, and duplicate years", async () => {
    const { app, query } = setup();
    expect((await request(app).get("/api/utility-bills/7").set("Authorization", "Bearer valid")).status).toBe(404);
    expect((await request(app).post(path).set("Authorization", "Bearer valid").send(input)).status).toBe(404);
    expect((await request(app).put(path).set("Authorization", "Bearer valid").send(input)).status).toBe(404);
    query.mockResolvedValueOnce({ rows: [] } as never).mockResolvedValueOnce({ rows: [{}] } as never);
    expect((await request(app).post(path).set("Authorization", "Bearer valid").send(input)).status).toBe(409);
  });

  it("rejects malformed asset IDs and years", async () => {
    const { app, query } = setup();
    expect((await request(app).get("/api/utility-bills/1e2").set("Authorization", "Bearer valid")).status).toBe(400);
    expect((await request(app).post("/api/utility-bills/7/2e3").set("Authorization", "Bearer valid").send(input)).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    { ...input, positions: [{ category: "Water", amountCents: 1 }, { category: " water ", amountCents: 2 }] },
    { ...input, positions: [{ category: " ", amountCents: 1 }] },
    { ...input, positions: [{ category: "Water", amountCents: 1.5 }] },
    { positions: [{ category: "Water", amountCents: 1, nonAllocable: "true" }] },
    { positions: [{ category: "Water", amountCents: 1, nonAllocable: true }, { category: " water ", amountCents: 2, nonAllocable: true }] },
    { positions: [{ category: "Water", amountCents: 10, subPositions: [{ category: "Cold", amountCents: 11 }] }] },
    { positions: [{ category: "Water", amountCents: 10, subPositions: [{ category: "Cold", amountCents: 5 }, { category: " cold ", amountCents: 5 }] }] },
    { positions: [{ category: "Water", amountCents: 10, subPositions: [{ category: "Cold", amountCents: -1 }] }] },
    { ...input, feeChanges: [{ month: 1, amountCents: 1 }] },
    { ...input, owner: "bob" }
  ])("rejects malformed billing input", async (invalid) => {
    const { app, query } = setup();
    expect((await request(app).post(path).set("Authorization", "Bearer valid").send(invalid)).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
});
