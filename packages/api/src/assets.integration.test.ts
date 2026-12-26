import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { createPostgresDataAccess } from "./postgres-repositories.js";
import { createSchema } from "./schema.js";
import { UserStore } from "./user-store.js";

describe.skipIf(!process.env.TEST_DATABASE_URL)("assets PostgreSQL integration", () => {
  it("persists assets while enforcing owner and participant isolation", async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
    let inTransaction = false;
    try {
      await pool.query("BEGIN");
      inTransaction = true;
      const schema = `test_${randomUUID().replaceAll("-", "")}`;
      await pool.query(`CREATE SCHEMA "${schema}"`);
      await pool.query("SELECT set_config('search_path', $1, true)", [schema]);
      await createSchema(pool);
      const auth = new AuthService("https://issuer.example", "client");
      vi.spyOn(auth, "verifyBearerToken").mockImplementation(async (subject) => ({
        sub: subject, name: subject, email: null
      }));
      const users = new UserStore(pool);
      const app = createApp(auth, users, createPostgresDataAccess(pool), "http://localhost:5173", {
        clientId: "public-client",
        authorizationUrl: "https://issuer.example/authorize",
        tokenUrl: "https://issuer.example/token"
      });

      const aliceUser = await request(app).post("/api/users").set("Authorization", "Bearer alice").send({
        name: "Alice's person", email: "person@example.com", postalAddress: "Person address"
      });
      const bobUser = await request(app).post("/api/users").set("Authorization", "Bearer bob").send({
        name: "Bob's person", email: "bobperson@example.com", postalAddress: "Other address"
      });
      const anotherAliceUser = await request(app).post("/api/users").set("Authorization", "Bearer alice").send({
        name: "Another person", email: "another@example.com", postalAddress: "Another address"
      });
      expect(aliceUser.status).toBe(201);
      expect(bobUser.status).toBe(201);
      expect(anotherAliceUser.status).toBe(201);
      const created = await request(app).post("/api/assets").set("Authorization", "Bearer alice").send({
        type: "house", postalAddress: " 1 Main St ", landlordId: null, tenantId: aliceUser.body.id
      });
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({
        type: "house", postalAddress: "1 Main St", landlordName: "alice", tenantName: "Alice's person"
      });
      const apartment = await request(app).post("/api/assets").set("Authorization", "Bearer alice").send({
        type: "apartment", postalAddress: "Apartment", landlordId: aliceUser.body.id, tenantId: null
      });
      expect(apartment.status).toBe(201);
      const bothPersonal = await request(app).post("/api/assets").set("Authorization", "Bearer alice").send({
        type: "house", postalAddress: "Other house", landlordId: aliceUser.body.id, tenantId: anotherAliceUser.body.id
      });
      expect(bothPersonal.status).toBe(201);
      expect(bothPersonal.body).toMatchObject({ landlordName: "Alice's person", tenantName: "Another person" });
      expect((await request(app).get("/api/assets").set("Authorization", "Bearer alice")).body).toHaveLength(3);
      expect((await request(app).get("/api/assets").set("Authorization", "Bearer bob")).body).toEqual([]);
      expect((await request(app).post("/api/assets").set("Authorization", "Bearer alice").send({
        type: "house", postalAddress: "Address", landlordId: null, tenantId: bobUser.body.id
      })).status).toBe(400);
      expect((await request(app).post("/api/assets").set("Authorization", "Bearer alice").send({
        type: "house", postalAddress: "Address", landlordId: bobUser.body.id, tenantId: aliceUser.body.id
      })).status).toBe(400);

      const schemaClient = await pool.connect();
      try {
        await schemaClient.query("SAVEPOINT duplicate_schema");
        await expect(createSchema(schemaClient)).rejects.toMatchObject({ code: "42P07" });
        await schemaClient.query("ROLLBACK TO SAVEPOINT duplicate_schema");
      } finally {
        schemaClient.release();
      }
      expect((await request(app).get("/api/assets").set("Authorization", "Bearer alice")).body).toHaveLength(3);

      const client = await pool.connect();
      try {
        await client.query("SAVEPOINT invalid_participant");
        await expect(client.query(
          "INSERT INTO assets (owner_subject, type, postal_address, landlord_user_id, tenant_user_id) VALUES ($1, $2, $3, $4, $5)",
          ["alice", "house", "Address", null, bobUser.body.id]
        )).rejects.toMatchObject({ code: "23503" });
        await client.query("ROLLBACK TO SAVEPOINT invalid_participant");
        await client.query("SAVEPOINT same_participant");
        await expect(client.query(
          "INSERT INTO assets (owner_subject, type, postal_address, landlord_user_id, tenant_user_id) VALUES ($1, $2, $3, $4, $5)",
          ["alice", "house", "Address", null, null]
        )).rejects.toMatchObject({ code: "23514" });
        await client.query("ROLLBACK TO SAVEPOINT same_participant");
      } finally {
        client.release();
      }
    } finally {
      if (inTransaction) await pool.query("ROLLBACK");
      await pool.end();
    }
  });
});
