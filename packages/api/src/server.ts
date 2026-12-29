import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { loadConfig } from "./config.js";
import { PaperlessArchive } from "./paperless-archive.js";
import { createPostgresDataAccess } from "./postgres-repositories.js";
import { UserStore } from "./user-store.js";

const envFile = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const config = loadConfig();
const pool = new Pool({ connectionString: config.databaseUrl });
const auth = new AuthService(config.oidcIssuer, config.oidcAudience, config.oidcJwksUri);
const users = new UserStore(pool);

const app = createApp(auth, users, createPostgresDataAccess(pool), config.corsOrigin, config.swaggerOAuth, {
  clientConfig: config.clientConfig,
  clientDirectory: fileURLToPath(new URL("../../client/dist", import.meta.url))
}, config.paperless && new PaperlessArchive(config.paperless));

app.listen(config.port, () => {
  console.log(`API listening on port ${config.port}`);
});
