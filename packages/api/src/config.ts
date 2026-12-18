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
  swaggerOAuth: SwaggerOAuthConfig;
}

export interface SwaggerOAuthConfig {
  clientId: string;
  authorizationUrl: string;
  tokenUrl: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const oidcIssuer = requireEnvFrom(env, "OIDC_ISSUER");
  return {
    port: Number(env.PORT ?? "3001"),
    corsOrigin: env.CORS_ORIGIN ?? "http://localhost:5173",
    oidcIssuer,
    oidcAudience: requireEnvFrom(env, "OIDC_AUDIENCE"),
    oidcJwksUri: env.OIDC_JWKS_URI || undefined,
    databaseUrl: env.DATABASE_URL ?? "postgres://postgres:postgres@db:5432/postgres",
    swaggerOAuth: {
      clientId: requireEnvFrom(env, "VITE_OIDC_CLIENT_ID"),
      authorizationUrl: env.SWAGGER_OIDC_AUTHORIZATION_URL || new URL("/application/o/authorize/", oidcIssuer).href,
      tokenUrl: env.SWAGGER_OIDC_TOKEN_URL || new URL("/application/o/token/", oidcIssuer).href
    }
  };
}

function requireEnvFrom(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
