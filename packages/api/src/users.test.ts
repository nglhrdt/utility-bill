import { errors as joseErrors } from "jose";
import { Pool } from "pg";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { UserStore } from "./user-store.js";
import { migrate } from "./migrate.js";

function setup() {
  const pool = new Pool();
  const query = vi.spyOn(pool, "query").mockResolvedValue({ rows: [] } as never);
  const auth = new AuthService("https://issuer.example", "client");
  const verify = vi.spyOn(auth, "verifyBearerToken").mockResolvedValue({ sub: "alice", name: "Alice", email: null });
  const users = new UserStore(pool);
  const app = createApp(auth, users, pool, "http://localhost:5173", {
    clientId: "public-client",
    authorizationUrl: "https://issuer.example/authorize",
    tokenUrl: "https://issuer.example/token"
  });
  return { app, query, verify, users };
}

describe("private users API", () => {
  it("requires valid authentication for listing, creating, and updating the address", async () => {
    const { app, verify, query } = setup();
    expect((await request(app).get("/api/users")).status).toBe(401);
    expect((await request(app).post("/api/users").send({})).status).toBe(401);
    expect((await request(app).put("/api/me/address").send({})).status).toBe(401);
    verify.mockRejectedValueOnce(new joseErrors.JWSSignatureVerificationFailed());
    expect((await request(app).get("/api/users").set("Authorization", "Bearer invalid")).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("uses the verified identity to scope the list and creation", async () => {
    const { app, users } = setup();
    vi.spyOn(users, "upsertUser").mockResolvedValue();
    const list = vi.spyOn(users, "list").mockResolvedValue([
      { id: null, name: "Alice", email: null, postalAddress: null, isSelf: true }
    ]);
    const create = vi.spyOn(users, "create").mockResolvedValue({
      id: 1, name: "Bob", email: "bob@example.com", postalAddress: "1 Main St", isSelf: false
    });
    const result = await request(app).get("/api/users").set("Authorization", "Bearer valid");
    expect(result.status).toBe(200);
    expect(result.body).toEqual([{ id: null, name: "Alice", email: null, postalAddress: null, isSelf: true }]);
    expect(list).toHaveBeenCalledWith("alice");
    const response = await request(app).post("/api/users").set("Authorization", "Bearer valid").send({
      name: " Bob ", email: " bob@example.com ", postalAddress: " 1 Main St "
    });
    expect(response.status).toBe(201);
    expect(create).toHaveBeenCalledWith("alice", {
      name: "Bob", email: "bob@example.com", postalAddress: "1 Main St"
    });
  });

  it.each([
    { name: " ", email: "bob@example.com", postalAddress: "Address" },
    { name: "Bob", email: "bad", postalAddress: "Address" },
    { name: "Bob", email: "bob@example.com", postalAddress: " " },
    { name: "Bob", email: "bob@example.com", postalAddress: "Address", owner: "bob" }
  ])("rejects invalid creation input", async (input) => {
    const { app, users } = setup();
    vi.spyOn(users, "upsertUser").mockResolvedValue();
    const create = vi.spyOn(users, "create");
    const response = await request(app).post("/api/users").set("Authorization", "Bearer valid").send(input);
    expect(response.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("updates only the verified user's address and rejects invalid input", async () => {
    const { app, users } = setup();
    vi.spyOn(users, "upsertUser").mockResolvedValue();
    const update = vi.spyOn(users, "updatePostalAddress").mockResolvedValue();
    expect((await request(app).put("/api/me/address").set("Authorization", "Bearer valid")
      .send({ postalAddress: " \n " })).status).toBe(400);
    expect((await request(app).put("/api/me/address").set("Authorization", "Bearer valid")
      .send({ postalAddress: " 1 Main St\nTown " })).status).toBe(204);
    expect(update).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith("alice", "1 Main St\nTown");
  });

  it("scopes database reads and writes to the authenticated subject", async () => {
    const { users, query } = setup();
    await users.list("alice");
    expect(query.mock.calls[0][0]).toContain("WHERE subject = $1");
    expect(query.mock.calls[0][0]).toContain("WHERE owner_subject = $1");
    expect(query.mock.calls[0][1]).toEqual(["alice"]);
    await users.create("alice", { name: "Bob", email: "bob@example.com", postalAddress: "Address" });
    expect(query.mock.calls[1][1]).toEqual(["alice", "Bob", "bob@example.com", "Address"]);
    await users.updatePostalAddress("alice", "New address");
    expect(query.mock.calls[2][0]).toContain("WHERE subject = $1");
    expect(query.mock.calls[2][1]).toEqual(["alice", "New address"]);
  });

  it("preserves the postal address when refreshing the authenticated identity", async () => {
    const { users, query } = setup();
    await users.upsertUser({ sub: "alice", name: "Alice", email: "alice@example.com" });
    const sql = query.mock.calls[0][0];
    expect(sql).not.toContain("postal_address");
    expect(query.mock.calls[0][1]).toEqual(["alice", "Alice", "alice@example.com"]);
  });

  it("creates the private user schema on migration", async () => {
    const pool = new Pool();
    const query = vi.spyOn(pool, "query").mockResolvedValue({ rows: [] } as never);
    await migrate(pool);
    const statements = query.mock.calls.map(([sql]) => String(sql));
    expect(statements.some((sql) => sql.includes("ADD COLUMN IF NOT EXISTS postal_address"))).toBe(true);
    expect(statements.some((sql) => sql.includes("owner_subject TEXT NOT NULL REFERENCES app_users(subject)"))).toBe(true);
  });
});
