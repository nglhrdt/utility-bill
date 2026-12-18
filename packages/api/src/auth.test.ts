import { afterEach, describe, expect, it, vi } from "vitest";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { AuthService, identityFromPayload } from "./auth.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("identityFromPayload", () => {
  it("maps claims to an authenticated identity", () => {
    expect(identityFromPayload({
      sub: "subject-1",
      name: "Ada",
      email: "ada@example.com"
    })).toEqual({ sub: "subject-1", name: "Ada", email: "ada@example.com" });
  });

  it("rejects payloads without a subject", () => {
    expect(() => identityFromPayload({ name: "Ada" })).toThrow("Token is missing subject");
  });

  it("falls back to preferred username and null email", () => {
    expect(identityFromPayload({ sub: "subject-1", preferred_username: "ada" }))
      .toEqual({ sub: "subject-1", name: "ada", email: null });
  });

  it("verifies the configured internal JWKS while enforcing the public issuer and audience", async () => {
    const issuer = "http://localhost:9000/application/o/utility-bill/";
    const audience = "utility-bill-client";
    const jwksUri = "http://authentik:9000/application/o/utility-bill/jwks/";
    const { privateKey, publicKey } = await generateKeyPair("RS256");
    const key = {
      ...await exportJWK(publicKey),
      kid: "test-key",
      use: "sig",
      alg: "RS256"
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ keys: [key] }), {
        headers: { "content-type": "application/json" }
      })
    ));
    const token = await new SignJWT({
      name: "Ada",
      email: "ada@example.com"
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject("subject-1")
      .setExpirationTime("5m")
      .sign(privateKey);

    const auth = new AuthService(issuer, audience, jwksUri);
    await expect(auth.verifyBearerToken(token))
      .resolves.toEqual({ sub: "subject-1", name: "Ada", email: "ada@example.com" });

    const tokenWithoutExpiry = await new SignJWT({ name: "Ada" })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject("subject-1")
      .sign(privateKey);
    await expect(auth.verifyBearerToken(tokenWithoutExpiry))
      .rejects.toThrow(/exp/i);
  });
});
