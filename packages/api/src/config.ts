export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export interface Config {
  port: number;
  corsOrigin: string;
  oidcIssuer: string;
  oidcAudience: string;
  oidcJwksUri?: string;
  databaseUrl: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? "3001"),
    corsOrigin: env.CORS_ORIGIN ?? "http://localhost:5173",
    oidcIssuer: requireEnvFrom(env, "OIDC_ISSUER"),
    oidcAudience: requireEnvFrom(env, "OIDC_AUDIENCE"),
    oidcJwksUri: env.OIDC_JWKS_URI || undefined,
    databaseUrl: env.DATABASE_URL ?? "postgres://postgres:postgres@db:5432/postgres"
  };
}

function requireEnvFrom(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
