import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("loads an internal JWKS URL while preserving the public issuer", () => {
    const config = loadConfig({
      OIDC_ISSUER: "http://localhost:9000/application/o/utility-bill/",
      OIDC_AUDIENCE: "utility-bill-client",
      VITE_OIDC_CLIENT_ID: "utility-bill-client",
      DATABASE_URL: "postgres://localhost/test",
      OIDC_JWKS_URI: "http://authentik:9000/application/o/utility-bill/jwks/"
    });

    expect(config.oidcIssuer).toBe("http://localhost:9000/application/o/utility-bill/");
    expect(config.oidcJwksUri).toBe("http://authentik:9000/application/o/utility-bill/jwks/");
    expect(config.clientConfig).toEqual({
      oidcIssuer: "http://localhost:9000/application/o/utility-bill/",
      oidcClientId: "utility-bill-client",
      oidcRedirectUri: undefined,
      oidcPostLogoutRedirectUri: undefined
    });
    expect(config.swaggerOAuth).toEqual({
      clientId: "utility-bill-client",
      authorizationUrl: "http://localhost:9000/application/o/authorize/",
      tokenUrl: "http://localhost:9000/application/o/token/"
    });
  });

  it("supports externally configured OAuth endpoint URLs", () => {
    const config = loadConfig({
      OIDC_ISSUER: "https://issuer.example/application/o/app/",
      OIDC_AUDIENCE: "audience",
      VITE_OIDC_CLIENT_ID: "public-client",
      DATABASE_URL: "postgres://localhost/test",
      VITE_OIDC_REDIRECT_URI: "https://app.example/callback",
      VITE_OIDC_POST_LOGOUT_REDIRECT_URI: "https://app.example/",
      SWAGGER_OIDC_AUTHORIZATION_URL: "https://login.example/custom/authorize",
      SWAGGER_OIDC_TOKEN_URL: "https://login.example/custom/token"
    });
    expect(config.swaggerOAuth.authorizationUrl).toBe("https://login.example/custom/authorize");
    expect(config.swaggerOAuth.tokenUrl).toBe("https://login.example/custom/token");
    expect(config.clientConfig.oidcRedirectUri).toBe("https://app.example/callback");
    expect(config.clientConfig.oidcPostLogoutRedirectUri).toBe("https://app.example/");
  });

  it("requires the public client ID for Swagger login", () => {
    expect(() => loadConfig({ OIDC_ISSUER: "https://issuer.example/", OIDC_AUDIENCE: "audience" }))
      .toThrow("Missing required environment variable: VITE_OIDC_CLIENT_ID");
  });

  it("enables Paperless only when its URL is configured", () => {
    const env = {
      OIDC_ISSUER: "https://issuer.example/application/o/app/", OIDC_AUDIENCE: "audience",
      VITE_OIDC_CLIENT_ID: "public-client", DATABASE_URL: "postgres://localhost/test"
    };
    expect(loadConfig(env).paperless).toBeUndefined();
    expect(() => loadConfig({ ...env, PAPERLESS_URL: "http://paperless:8000" }))
      .toThrow("Missing required environment variable: PAPERLESS_OIDC_CLIENT_ID");
    expect(loadConfig({ ...env, PAPERLESS_URL: "http://paperless:8000", PAPERLESS_OIDC_CLIENT_ID: "paperless" }).paperless).toEqual({
      url: "http://paperless:8000", publicUrl: "http://paperless:8000", oidcClientId: "paperless",
      oidcProviderId: "authentik", tokenUrl: "https://issuer.example/application/o/token/", appClientId: "public-client"
    });
  });

  it("requires an explicit database URL", () => {
    expect(() => loadConfig({
      OIDC_ISSUER: "https://issuer.example/", OIDC_AUDIENCE: "audience", VITE_OIDC_CLIENT_ID: "client"
    })).toThrow("Missing required environment variable: DATABASE_URL");
  });
});
