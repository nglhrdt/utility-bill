import { useEffect, useRef, useState, type MouseEvent } from "react";
import { LogOut, Menu } from "lucide-react";
import type { AuthenticatedUser } from "@utility-bill/shared";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "./ui/sheet";
import { AddLandlordPage, LandlordListPage } from "./LandlordPages";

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

  function navigate(to: string) {
    window.history.pushState({}, "", to);
    setPath(to);
    setMenuOpen(false);
  }

  function navigateLink(event: MouseEvent<HTMLAnchorElement>, to: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }

  const navigation = (
    <nav className="main-nav" aria-label="Main navigation">
      <a href="/landlords" aria-current={path === "/landlords" ? "page" : undefined} onClick={(event) => navigateLink(event, "/landlords")}>Landlords</a>
      <a href="/landlords/new" aria-current={path === "/landlords/new" ? "page" : undefined} onClick={(event) => navigateLink(event, "/landlords/new")}>Add landlord</a>
    </nav>
  );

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
      <main className={path === "/" ? "center app-main" : "app-main"}>
        {path === "/landlords" && accessToken ? <LandlordListPage accessToken={accessToken} /> :
          path === "/landlords/new" && accessToken ? <AddLandlordPage accessToken={accessToken} onCreated={() => navigate("/landlords")} /> :
            <Card className="w-full max-w-md">
              <CardHeader><CardTitle>Signed in</CardTitle></CardHeader>
              <CardContent><p className="text-muted">{user.name}</p></CardContent>
            </Card>}
      </main>
    </div>
  );
}
