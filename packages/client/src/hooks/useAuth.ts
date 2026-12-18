import { useCallback, useEffect, useState } from "react";
import type { User } from "oidc-client-ts";
import { userManager } from "../auth/auth";

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    userManager.getUser().then((stored) => {
      if (active) {
        setUser(stored);
        setLoading(false);
      }
    }).catch(() => {
      if (active) setLoading(false);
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
      await userManager.signinRedirect();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setLoginError(
        /fetch/i.test(message)
          ? "Could not reach the identity provider. Check VITE_OIDC_ISSUER in the workspace .env and ensure Authentik is running."
          : message || "Unable to start login."
      );
    }
  }, []);

  const logout = useCallback(async () => {
    await userManager.signoutRedirect();
  }, []);

  return { user, loading, login, logout, loginError };
}
