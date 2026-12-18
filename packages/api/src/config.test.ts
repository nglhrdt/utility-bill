import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("loads an internal JWKS URL while preserving the public issuer", () => {
    const config = loadConfig({
      OIDC_ISSUER: "http://localhost:9000/application/o/utility-bill/",
      OIDC_AUDIENCE: "utility-bill-client",
      VITE_OIDC_CLIENT_ID: "utility-bill-client",
      OIDC_JWKS_URI: "http://authentik:9000/application/o/utility-bill/jwks/"
    });

    expect(config.oidcIssuer).toBe("http://localhost:9000/application/o/utility-bill/");
    expect(config.oidcJwksUri).toBe("http://authentik:9000/application/o/utility-bill/jwks/");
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
      SWAGGER_OIDC_AUTHORIZATION_URL: "https://login.example/custom/authorize",
      SWAGGER_OIDC_TOKEN_URL: "https://login.example/custom/token"
    });
    expect(config.swaggerOAuth.authorizationUrl).toBe("https://login.example/custom/authorize");
    expect(config.swaggerOAuth.tokenUrl).toBe("https://login.example/custom/token");
  });

  it("requires the public client ID for Swagger login", () => {
    expect(() => loadConfig({ OIDC_ISSUER: "https://issuer.example/", OIDC_AUDIENCE: "audience" }))
      .toThrow("Missing required environment variable: VITE_OIDC_CLIENT_ID");
  });
});
