import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { createPostgresDataAccess } from "./postgres-repositories.js";
import { createSchema } from "./schema.js";
import { UserStore } from "./user-store.js";

describe.skipIf(!process.env.TEST_DATABASE_URL)("utility bills PostgreSQL integration", () => {
  it("persists, updates, compares and isolates annual bills", async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
    let started = false;
    try {
      await pool.query("BEGIN");
      started = true;
      const schema = `test_${randomUUID().replaceAll("-", "")}`;
      await pool.query(`CREATE SCHEMA "${schema}"`);
      await pool.query("SELECT set_config('search_path', $1, true)", [schema]);
      await createSchema(pool);
      const auth = new AuthService("https://issuer.example", "client");
      vi.spyOn(auth, "verifyBearerToken").mockImplementation(async (subject) => ({ sub: subject, name: subject, email: null }));
      const app = createApp(auth, new UserStore(pool), createPostgresDataAccess(pool), "http://localhost:5173", {
        clientId: "client", authorizationUrl: "https://issuer.example/authorize", tokenUrl: "https://issuer.example/token"
      });
      const person = await request(app).post("/api/users").set("Authorization", "Bearer alice").send({
        name: "Tenant", email: "tenant@example.com", postalAddress: "Address"
      });
      expect(person.status).toBe(201);
      const asset = await request(app).post("/api/assets").set("Authorization", "Bearer alice").send({
        type: "house", postalAddress: "Address", landlordId: null, tenantId: person.body.id
      });
      expect(asset.status).toBe(201);
      const assetId = asset.body.id;
      const feeChanges = [{ year: 2024, month: 12, amountCents: 2000 }, { year: 2025, month: 7, amountCents: 3000 }];
      expect((await request(app).put(`/api/assets/${assetId}/fees`).set("Authorization", "Bearer " + "alice").send({ feeChanges })).status).toBe(204);
      expect((await request(app).put(`/api/assets/${assetId}/fees`).set("Authorization", "Bearer " + "bob").send({ feeChanges })).status).toBe(404);
      const input = {
        positions: [
          { category: "Water", amountCents: 50000, subPositions: [{ category: "Cold", amountCents: 30000 }] },
          { category: "Repair", amountCents: 10000, nonAllocable: true }
        ]
      };
      const path = `/api/utility-bills/${assetId}`;
      const created = await request(app).post(`${path}/2025`).set("Authorization", "Bearer alice").send(input);
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({ allocableCents: 50000, nonAllocableCents: 10000, totalCents: 60000, paidCents: 30000, balanceCents: 20000 });
      expect((await request(app).post(`${path}/2025`).set("Authorization", "Bearer alice").send(input)).status).toBe(409);
      expect((await request(app).post(`${path}/2024`).set("Authorization", "Bearer alice").send(input)).status).toBe(201);
      const updated = { ...input, positions: [{ category: "Water", amountCents: 20000 }] };
      expect((await request(app).put(`${path}/2025`).set("Authorization", "Bearer alice").send(updated)).body.balanceCents).toBe(-10000);
      const listed = await request(app).get(path).set("Authorization", "Bearer alice");
      expect(listed.body.map((bill: { year: number }) => bill.year)).toEqual([2025, 2024]);
      expect(listed.body[1].positions).toEqual(input.positions);
      expect(listed.body[1].paidCents).toBe(2000);
      expect((await request(app).put(`/api/assets/${assetId}/fees`).set("Authorization", "Bearer " + "alice").send({
        feeChanges: [{ year: 2025, month: 1, amountCents: 1000 }]
      })).status).toBe(204);
      expect((await request(app).get(path).set("Authorization", "Bearer " + "alice")).body[0].paidCents).toBe(12000);
      expect((await request(app).get(path).set("Authorization", "Bearer bob")).status).toBe(404);
      expect((await request(app).post(`${path}/2026`).set("Authorization", "Bearer bob").send(input)).status).toBe(404);
      expect((await request(app).put(`${path}/2025`).set("Authorization", "Bearer bob").send(input)).status).toBe(404);
      const utilityBills = createPostgresDataAccess(pool).utilityBills;
      expect(await utilityBills.findStatement("alice", assetId, 2025)).toMatchObject({
        assetAddress: "Address",
        landlord: { name: "alice", postalAddress: null },
        tenant: { name: "Tenant", postalAddress: "Address" },
        bill: { year: 2025, positions: updated.positions }
      });
      expect(await utilityBills.findStatement("bob", assetId, 2025)).toBeNull();
      expect((await request(app).get(`${path}/2025/pdf`).set("Authorization", "Bearer alice")).status).toBe(422);
      await request(app).put("/api/me/address").set("Authorization", "Bearer alice").send({ postalAddress: "Owner street" });
      expect((await request(app).get(`${path}/2025/pdf`).set("Authorization", "Bearer alice")).status).toBe(200);
    } finally {
      if (started) await pool.query("ROLLBACK");
      await pool.end();
    }
  });
});
