import { Pool } from "pg";
import { createSchema } from "./schema.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("Missing required environment variable: DATABASE_URL");

const pool = new Pool({ connectionString });
try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    try {
      await createSchema(client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
  }
  console.log("Database schema created.");
} finally {
  await pool.end();
}
