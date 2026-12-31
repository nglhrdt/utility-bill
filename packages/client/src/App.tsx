import { useEffect, useState } from "react";
import { AuthPage } from "./components/AuthPage";
import { userManager } from "./auth/auth";
import { useAuth } from "./hooks/useAuth";
import { useAuthenticatedUser } from "./hooks/useAuthenticatedUser";
import { parseBillRoute } from "./lib/billRoute";
import { isAssetRoute } from "./lib/assetRoute";

export default function App() {
  const { user: oidcUser, loading: authLoading, login, logout, loginError } = useAuth();
  const [callbackComplete, setCallbackComplete] = useState(false);

  useEffect(() => {
    if (window.location.pathname === "/callback") {
      userManager.signinRedirectCallback().then((user) => {
        const state = user.state;
        const returnTo = state && typeof state === "object" && "returnTo" in state && typeof state.returnTo === "string" && (parseBillRoute(state.returnTo) || isAssetRoute(state.returnTo))
          ? state.returnTo : "/";
        window.history.replaceState({}, "", returnTo);
        setCallbackComplete(true);
      }).catch(() => setCallbackComplete(true));
    } else {
      setCallbackComplete(true);
    }
  }, []);

  const accessToken = oidcUser?.access_token;
  const currentUser = useAuthenticatedUser(accessToken);
  const signedOut = callbackComplete && !authLoading && !oidcUser;

  return (
    <AuthPage
      user={currentUser.data}
      loading={!callbackComplete || authLoading || Boolean(accessToken && currentUser.isLoading)}
      error={Boolean(accessToken && currentUser.isError)}
      onLogin={() => void login()}
      onLogout={() => void logout()}
      signedOut={signedOut}
      loginError={loginError}
      accessToken={accessToken}
    />
  );
}
