import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

export interface VerifiedIdentity {
  sub: string;
  name: string;
  email: string | null;
}

export class AuthService {
  private jwksPromise: Promise<ReturnType<typeof createRemoteJWKSet>> | undefined;

  constructor(
    private readonly issuer: string,
    private readonly audience: string,
    private readonly jwksUri?: string
  ) {
  }

  async verifyBearerToken(token: string): Promise<VerifiedIdentity> {
    this.jwksPromise ??= this.loadJwks();
    const jwks = await this.jwksPromise;
    const { payload } = await jwtVerify(token, jwks, {
      issuer: this.issuer,
      audience: this.audience,
      requiredClaims: ["exp", "sub"]
    });
    return identityFromPayload(payload);
  }

  private async loadJwks(): Promise<ReturnType<typeof createRemoteJWKSet>> {
    if (this.jwksUri) {
      return createRemoteJWKSet(new URL(this.jwksUri));
    }
    const discoveryUrl = new URL(".well-known/openid-configuration", `${this.issuer.replace(/\/$/, "")}/`);
    const response = await fetch(discoveryUrl);
    if (!response.ok) {
      throw new Error("Unable to load OIDC discovery document");
    }
    const discovery = await response.json() as { jwks_uri?: string };
    if (!discovery.jwks_uri) {
      throw new Error("OIDC discovery document is missing jwks_uri");
    }
    return createRemoteJWKSet(new URL(discovery.jwks_uri));
  }
}

export function identityFromPayload(payload: JWTPayload): VerifiedIdentity {
  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Token is missing subject");
  }
  return {
    sub: payload.sub,
    name: typeof payload.name === "string" && payload.name
      ? payload.name
      : typeof payload.preferred_username === "string"
        ? payload.preferred_username
        : "Signed-in user",
    email: typeof payload.email === "string" ? payload.email : null
  };
}
