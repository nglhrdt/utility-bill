import { readFile } from "node:fs/promises";
import type { Pool, PoolClient } from "pg";

export async function createSchema(database: Pool | PoolClient): Promise<void> {
  const schema = await readFile(new URL("../schema.sql", import.meta.url), "utf8");
  await database.query(schema);
}
