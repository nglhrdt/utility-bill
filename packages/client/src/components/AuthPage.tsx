import { LogOut } from "lucide-react";
import type { AuthenticatedUser } from "@utility-bill/shared";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

interface AuthPageProps {
  user: AuthenticatedUser | undefined;
  loading: boolean;
  error: boolean;
  onLogin: () => void;
  onLogout: () => void;
  signedOut: boolean;
  loginError?: string | null;
}

export function AuthPage({ user, loading, error, onLogin, onLogout, signedOut, loginError }: AuthPageProps) {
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
  return (
    <main className="center">
      <Card className="w-full max-w-md">
        <CardHeader><CardTitle>Signed in</CardTitle></CardHeader>
        <CardContent>
          <p className="text-muted">{user.name}</p>
          <Button variant="outline" onClick={onLogout}>
            <LogOut className="mr-2 h-4 w-4" />
            Log out
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
