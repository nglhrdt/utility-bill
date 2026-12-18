import { UserManager, WebStorageStateStore } from "oidc-client-ts";

export function createUserManager(): UserManager {
  return new UserManager({
    authority: import.meta.env.VITE_OIDC_ISSUER,
    client_id: import.meta.env.VITE_OIDC_CLIENT_ID,
    redirect_uri: import.meta.env.VITE_OIDC_REDIRECT_URI ?? `${window.location.origin}/callback`,
    post_logout_redirect_uri: import.meta.env.VITE_OIDC_POST_LOGOUT_REDIRECT_URI ?? window.location.origin,
    response_type: "code",
    scope: "openid profile email",
    automaticSilentRenew: true,
    userStore: new WebStorageStateStore({ store: window.sessionStorage })
  });
}

export const userManager = createUserManager();
