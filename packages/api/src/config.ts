import type { ClientConfig } from "@utility-bill/shared";
import type { PaperlessConfig } from "./paperless-archive.js";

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
  clientConfig: ClientConfig;
  paperless?: PaperlessConfig;
}

export interface SwaggerOAuthConfig {
  clientId: string;
  authorizationUrl: string;
  tokenUrl: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const oidcIssuer = requireEnvFrom(env, "OIDC_ISSUER");
  const clientId = requireEnvFrom(env, "VITE_OIDC_CLIENT_ID");
  return {
    port: Number(env.PORT ?? "3001"),
    corsOrigin: env.CORS_ORIGIN ?? "http://localhost:5173",
    oidcIssuer,
    oidcAudience: requireEnvFrom(env, "OIDC_AUDIENCE"),
    oidcJwksUri: env.OIDC_JWKS_URI || undefined,
    databaseUrl: requireEnvFrom(env, "DATABASE_URL"),
    swaggerOAuth: {
      clientId,
      authorizationUrl: env.SWAGGER_OIDC_AUTHORIZATION_URL || new URL("/application/o/authorize/", oidcIssuer).href,
      tokenUrl: env.SWAGGER_OIDC_TOKEN_URL || new URL("/application/o/token/", oidcIssuer).href
    },
    clientConfig: {
      oidcIssuer,
      oidcClientId: clientId,
      oidcRedirectUri: env.VITE_OIDC_REDIRECT_URI || undefined,
      oidcPostLogoutRedirectUri: env.VITE_OIDC_POST_LOGOUT_REDIRECT_URI || undefined
    },
    paperless: env.PAPERLESS_URL ? {
      url: env.PAPERLESS_URL,
      publicUrl: env.PAPERLESS_PUBLIC_URL || env.PAPERLESS_URL,
      oidcClientId: requireEnvFrom(env, "PAPERLESS_OIDC_CLIENT_ID"),
      oidcProviderId: env.PAPERLESS_OIDC_PROVIDER_ID || "authentik",
      tokenUrl: env.PAPERLESS_OIDC_TOKEN_URL || new URL("/application/o/token/", oidcIssuer).href,
      appClientId: clientId
    } : undefined
  };
}

function requireEnvFrom(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
