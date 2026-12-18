import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthPage } from "./AuthPage";

describe("AuthPage", () => {
  it("shows login when signed out", () => {
    render(<AuthPage user={undefined} loading={false} error={false} signedOut onLogin={vi.fn()} onLogout={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
  });

  it("shows login errors", () => {
    render(<AuthPage
      user={undefined}
      loading={false}
      error={false}
      signedOut
      loginError="OIDC provider is unavailable"
      onLogin={vi.fn()}
      onLogout={vi.fn()}
    />);
    expect(screen.getByRole("alert")).toHaveTextContent("OIDC provider is unavailable");
  });

  it("shows loading state", () => {
    render(<AuthPage user={undefined} loading error={false} signedOut={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });

  it("shows card and logout for an authenticated user", () => {
    render(<AuthPage
      user={{ sub: "1", name: "Ada", email: "ada@example.com" }}
      loading={false}
      error={false}
      signedOut={false}
      onLogin={vi.fn()}
      onLogout={vi.fn()}
    />);
    expect(screen.getByRole("heading", { name: "Signed in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
  });

  it("shows a recoverable error", () => {
    render(<AuthPage user={undefined} loading={false} error signedOut={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Unable to sign in" })).toBeInTheDocument();
  });
});
