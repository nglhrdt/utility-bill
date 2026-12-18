import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("loads an internal JWKS URL while preserving the public issuer", () => {
    const config = loadConfig({
      OIDC_ISSUER: "http://localhost:9000/application/o/utility-bill/",
      OIDC_AUDIENCE: "utility-bill-client",
      OIDC_JWKS_URI: "http://authentik:9000/application/o/utility-bill/jwks/"
    });

    expect(config.oidcIssuer).toBe("http://localhost:9000/application/o/utility-bill/");
    expect(config.oidcJwksUri).toBe("http://authentik:9000/application/o/utility-bill/jwks/");
  });
});
