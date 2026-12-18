import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthPage } from "./AuthPage";

let desktop: EventTarget & { matches: boolean };

beforeEach(() => {
  desktop = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", vi.fn(() => desktop));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("AuthPage", () => {
  it("shows login when signed out", () => {
    render(<AuthPage user={undefined} loading={false} error={false} signedOut onLogin={vi.fn()} onLogout={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open menu" })).not.toBeInTheDocument();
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

  it("opens the menu and logs out for an authenticated user", async () => {
    const onLogout = vi.fn();
    render(<AuthPage
      user={{ sub: "1", name: "Ada", email: "ada@example.com" }}
      loading={false}
      error={false}
      signedOut={false}
      onLogin={vi.fn()}
      onLogout={onLogout}
    />);
    expect(screen.getByRole("heading", { name: "Signed in" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Log out" }));
    expect(onLogout).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("offers logout in the persistent sidebar", () => {
    const onLogout = vi.fn();
    render(<AuthPage
      user={{ sub: "1", name: "Ada", email: "ada@example.com" }}
      loading={false}
      error={false}
      signedOut={false}
      onLogin={vi.fn()}
      onLogout={onLogout}
    />);
    fireEvent.click(within(screen.getByRole("complementary", { name: "Menu" })).getByRole("button", { name: "Log out" }));
    expect(onLogout).toHaveBeenCalledOnce();
  });

  it("navigates between landlord pages from the menu and supports browser history", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("[]")));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><AuthPage
      user={{ sub: "1", name: "Ada", email: "ada@example.com" }}
      accessToken="token"
      loading={false}
      error={false}
      signedOut={false}
      onLogin={vi.fn()}
      onLogout={vi.fn()}
    /></QueryClientProvider>);
    const nav = within(screen.getByRole("complementary", { name: "Menu" })).getByRole("navigation");
    fireEvent.click(within(nav).getByRole("link", { name: "Landlords" }));
    expect(await screen.findByText(/No landlords/)).toBeInTheDocument();
    expect(window.location.pathname).toBe("/landlords");
    fireEvent.click(within(nav).getByRole("link", { name: "Add landlord" }));
    expect(screen.getByRole("heading", { name: "Add landlord" })).toBeInTheDocument();
    act(() => {
      window.history.replaceState({}, "", "/landlords");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByRole("heading", { name: "Landlords" })).toBeInTheDocument();
  });

  it("navigates from the mobile menu and closes it", async () => {
    const client = new QueryClient();
    render(<QueryClientProvider client={client}><AuthPage
      user={{ sub: "1", name: "Ada", email: null }}
      accessToken="token"
      loading={false}
      error={false}
      signedOut={false}
      onLogin={vi.fn()}
      onLogout={vi.fn()}
    /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Menu" })).getByRole("link", { name: "Add landlord" }));
    expect(screen.getByRole("heading", { name: "Add landlord" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes the mobile drawer when the viewport becomes desktop-sized", async () => {
    render(<AuthPage
      user={{ sub: "1", name: "Ada", email: "ada@example.com" }}
      loading={false}
      error={false}
      signedOut={false}
      onLogin={vi.fn()}
      onLogout={vi.fn()}
    />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    act(() => {
      desktop.matches = true;
      desktop.dispatchEvent(new Event("change"));
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(within(screen.getByRole("complementary", { name: "Menu" })).getByRole("button", { name: "Log out" })).toHaveFocus();
  });

  it("closes the menu with Escape and returns focus to its trigger", async () => {
    render(<AuthPage
      user={{ sub: "1", name: "Ada", email: "ada@example.com" }}
      loading={false}
      error={false}
      signedOut={false}
      onLogin={vi.fn()}
      onLogout={vi.fn()}
    />);
    const trigger = screen.getByRole("button", { name: "Open menu" });
    fireEvent.click(trigger);
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("shows a recoverable error", () => {
    render(<AuthPage user={undefined} loading={false} error signedOut={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Unable to sign in" })).toBeInTheDocument();
  });
});
