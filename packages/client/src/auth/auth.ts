import { UserManager, WebStorageStateStore } from "oidc-client-ts";

export function createUserManager(): UserManager {
  const config = window.__UTILITY_BILL_CONFIG__;
  const authority = config?.oidcIssuer ?? import.meta.env.VITE_OIDC_ISSUER;
  const clientId = config?.oidcClientId ?? import.meta.env.VITE_OIDC_CLIENT_ID;
  if (!authority || !clientId) throw new Error("Missing browser OIDC configuration");
  return new UserManager({
    authority,
    client_id: clientId,
    redirect_uri: (config ? config.oidcRedirectUri : import.meta.env.VITE_OIDC_REDIRECT_URI) ?? `${window.location.origin}/callback`,
    post_logout_redirect_uri: (config ? config.oidcPostLogoutRedirectUri : import.meta.env.VITE_OIDC_POST_LOGOUT_REDIRECT_URI) ?? window.location.origin,
    response_type: "code",
    scope: "openid profile email offline_access",
    automaticSilentRenew: true,
    userStore: new WebStorageStateStore({ store: window.sessionStorage })
  });
}

export const userManager = createUserManager();
