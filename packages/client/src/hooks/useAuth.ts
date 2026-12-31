import { useCallback, useEffect, useState } from "react";
import type { User } from "oidc-client-ts";
import { userManager } from "../auth/auth";
import { parseBillRoute } from "../lib/billRoute";
import { isAssetRoute } from "../lib/assetRoute";

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    userManager.getUser().then(async (stored) => {
      if (!active) return;
      const current = stored?.expired ? await userManager.signinSilent() : stored;
      if (active) {
        setUser(current);
        setLoading(false);
      }
    }).catch(() => {
      if (active) {
        setLoginError("Unable to restore your session. Please log in again.");
        setLoading(false);
      }
    });
    const remove = userManager.events.addUserLoaded((loaded) => setUser(loaded));
    const removeUnload = userManager.events.addUserUnloaded(() => setUser(null));
    return () => {
      active = false;
      remove();
      removeUnload();
    };
  }, []);

  const login = useCallback(async () => {
    setLoginError(null);
    try {
      const path = window.location.pathname;
      await userManager.signinRedirect(parseBillRoute(path) || isAssetRoute(path) ? { state: { returnTo: path } } : undefined);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setLoginError(
        /fetch/i.test(message)
          ? "Could not reach the identity provider. Check OIDC_ISSUER and ensure Authentik is running."
          : message || "Unable to start login."
      );
    }
  }, []);

  const logout = useCallback(async () => {
    await userManager.signoutRedirect();
  }, []);

  return { user, loading, login, logout, loginError };
}
