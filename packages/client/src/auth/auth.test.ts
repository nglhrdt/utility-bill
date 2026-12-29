import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  delete window.__UTILITY_BILL_CONFIG__;
  vi.resetModules();
});

describe("browser OIDC configuration", () => {
  it("uses runtime settings and same-origin redirect defaults", async () => {
    window.__UTILITY_BILL_CONFIG__ = {
      oidcIssuer: "https://login.example/application/o/utility-bill/",
      oidcClientId: "runtime-client"
    };
    const { createUserManager } = await import("./auth");
    const settings = createUserManager().settings;
    expect(settings.authority).toBe("https://login.example/application/o/utility-bill/");
    expect(settings.client_id).toBe("runtime-client");
    expect(settings.scope).toBe("openid profile email offline_access");
    expect(settings.redirect_uri).toBe(`${window.location.origin}/callback`);
    expect(settings.post_logout_redirect_uri).toBe(window.location.origin);
  });

  it("uses explicitly configured redirect URLs", async () => {
    window.__UTILITY_BILL_CONFIG__ = {
      oidcIssuer: "https://login.example/",
      oidcClientId: "runtime-client",
      oidcRedirectUri: "https://app.example/callback",
      oidcPostLogoutRedirectUri: "https://app.example/"
    };
    const { createUserManager } = await import("./auth");
    const settings = createUserManager().settings;
    expect(settings.redirect_uri).toBe("https://app.example/callback");
    expect(settings.post_logout_redirect_uri).toBe("https://app.example/");
  });
});
