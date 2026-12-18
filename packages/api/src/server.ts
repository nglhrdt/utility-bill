import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { loadConfig } from "./config.js";
import { migrate } from "./migrate.js";
import { UserStore } from "./user-store.js";

const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const config = loadConfig();
const pool = new Pool({ connectionString: config.databaseUrl });
const auth = new AuthService(config.oidcIssuer, config.oidcAudience, config.oidcJwksUri);
const users = new UserStore(pool);

await migrate(pool);
const app = createApp(auth, users, pool, config.corsOrigin, config.swaggerOAuth);

app.listen(config.port, () => {
  console.log(`API listening on port ${config.port}`);
});
