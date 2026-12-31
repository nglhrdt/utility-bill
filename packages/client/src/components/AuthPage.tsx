import { useEffect, useRef, useState, type MouseEvent } from "react";
import { LogOut, Menu } from "lucide-react";
import type { AuthenticatedUser } from "@utility-bill/shared";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "./ui/sheet";
import { UsersPage } from "./UsersPage";
import { AssetDetailPage, AssetsPage, CreateAssetPage } from "./AssetsPage";
import { UtilityBillsPage } from "./UtilityBillsPage";
import { BillDetail, BillOverview } from "./BillOverview";
import { parseBillRoute } from "../lib/billRoute";
import { parseAssetRoute } from "../lib/assetRoute";

interface AuthPageProps {
  user: AuthenticatedUser | undefined;
  loading: boolean;
  error: boolean;
  onLogin: () => void;
  onLogout: () => void;
  signedOut: boolean;
  loginError?: string | null;
  accessToken?: string;
}

export function AuthPage({ user, loading, error, onLogin, onLogout, signedOut, loginError, accessToken }: AuthPageProps) {
  if (loading) {
    return <main className="center"><p role="status">Loading...</p></main>;
  }
  if (signedOut) {
    return (
      <main className="center">
        <div>
          <Button onClick={onLogin}>Log in</Button>
          {loginError && <p className="text-error" role="alert">{loginError}</p>}
        </div>
      </main>
    );
  }
  if (error) {
    return (
      <main className="center">
        <Card className="w-full max-w-md">
          <CardHeader><CardTitle>Unable to sign in</CardTitle></CardHeader>
          <CardContent>
            <p className="text-muted">Please try logging in again.</p>
            <Button onClick={onLogin}>Retry login</Button>
          </CardContent>
        </Card>
      </main>
    );
  }
  if (!user) return null;

  return <SignedInPage user={user} onLogout={onLogout} accessToken={accessToken} />;
}

function SignedInPage({ user, onLogout, accessToken }: { user: AuthenticatedUser; onLogout: () => void; accessToken?: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [path, setPath] = useState(window.location.pathname);
  const desktopLogoutRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handlePopState = () => setPath(window.location.pathname);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    closeOnDesktop();
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [menuOpen]);

  function navigate(event: MouseEvent<HTMLAnchorElement>, destination: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.pushState({}, "", destination);
    setPath(destination);
    setMenuOpen(false);
  }

  const navigation = accessToken && (
    <nav className="main-nav" aria-label="Main navigation">
      <a href="/" aria-current={path === "/" ? "page" : undefined} onClick={(event) => navigate(event, "/")}>Home</a>
      <a href="/users" aria-current={path === "/users" ? "page" : undefined} onClick={(event) => navigate(event, "/users")}>Users</a>
      <a href="/assets" aria-current={path === "/assets" || path.startsWith("/assets/") ? "page" : undefined} onClick={(event) => navigate(event, "/assets")}>Assets</a>
      <a href="/utility-bills" aria-current={path === "/utility-bills" ? "page" : undefined} onClick={(event) => navigate(event, "/utility-bills")}>Utility bills</a>
    </nav>
  );

  const detail = parseBillRoute(path);
  const billDetailPath = path.startsWith("/utility-bills/");
  const assetId = parseAssetRoute(path);
  const assetDetailPath = path.startsWith("/assets/");

  const logoutContent = (
    <>
      <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
      Log out
    </>
  );

  return (
    <div className="app-shell">
      <header className="app-header">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" aria-label="Open menu">
              <Menu aria-hidden="true" size={20} />
            </Button>
          </SheetTrigger>
          <SheetContent
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              if (window.matchMedia("(min-width: 768px)").matches) {
                event.preventDefault();
                desktopLogoutRef.current?.focus();
              }
            }}
          >
            <SheetTitle className="sheet-title">Menu</SheetTitle>
            {navigation}
            <SheetClose asChild>
              <Button type="button" variant="outline" onClick={onLogout}>
                {logoutContent}
              </Button>
            </SheetClose>
          </SheetContent>
        </Sheet>
      </header>
      <aside className="desktop-sidebar" aria-label="Menu">
        <h2 className="sheet-title">Menu</h2>
        {navigation}
        <Button ref={desktopLogoutRef} type="button" variant="outline" onClick={onLogout}>
          {logoutContent}
        </Button>
      </aside>
      <main className={accessToken && (path === "/" || path === "/users" || path === "/assets" || assetDetailPath || path === "/utility-bills" || billDetailPath) ? "app-main" : "center app-main"}>
        {path === "/" && accessToken ? <BillOverview accessToken={accessToken} navigate={navigate} /> :
          path === "/users" && accessToken ? <UsersPage accessToken={accessToken} /> :
          path === "/assets" && accessToken ? <AssetsPage accessToken={accessToken} navigate={navigate} /> :
          path === "/assets/new" && accessToken ? <CreateAssetPage accessToken={accessToken} navigate={navigate} /> :
          assetDetailPath && accessToken ? assetId !== null ? <AssetDetailPage accessToken={accessToken} assetId={assetId} navigate={navigate} /> :
            <div className="page-content"><h1>Asset not found</h1><a href="/assets" onClick={(event) => navigate(event, "/assets")}>Back to assets</a></div> :
          path === "/utility-bills" && accessToken ? <UtilityBillsPage accessToken={accessToken} /> :
          billDetailPath && accessToken ? detail ? <BillDetail accessToken={accessToken} assetId={detail.assetId} year={detail.year} navigate={navigate} /> :
            <div className="page-content"><h1>Utility bill not found</h1><a href="/" onClick={(event) => navigate(event, "/")}>Back to utility bills</a></div> : <Card className="w-full max-w-md">
          <CardHeader><CardTitle>Signed in</CardTitle></CardHeader>
          <CardContent><p className="text-muted">{user.name}</p></CardContent>
        </Card>}
      </main>
    </div>
  );
}
