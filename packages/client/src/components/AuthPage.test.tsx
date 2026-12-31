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

  it("opens the private user list from the mobile menu", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/users" ? [
      { id: null, name: "Ada", email: "ada@example.com", postalAddress: null, isSelf: true }
    ] : []))));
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
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Menu" })).getByRole("link", { name: "Users" }));
    expect(await screen.findByText("Ada (you)")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/users");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("opens assets from the menu and supports browser history", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(
      url === "/api/users" ? [{ id: null, name: "Ada", email: null, postalAddress: null, isSelf: true }] : []
    ))));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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
    fireEvent.click(within(screen.getByRole("dialog", { name: "Menu" })).getByRole("link", { name: "Assets" }));
    expect(await screen.findByText("No assets have been added yet.")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/assets");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    act(() => {
      window.history.replaceState({}, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(await screen.findByText("No utility bills have been added yet.")).toBeInTheDocument();
  });

  it("opens asset details and handles history, direct links, and invalid routes", async () => {
    const asset = { id: 7, type: "house", postalAddress: "1 Main St", landlordName: "Ada", tenantName: "Bob", feeChanges: [] };
    const secondAsset = { ...asset, id: 8, postalAddress: "2 Main St" };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/users" ? [] : [asset, secondAsset]))));
    window.history.replaceState({}, "", "/assets");
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><AuthPage
      user={{ sub: "1", name: "Ada", email: null }} accessToken="token"
      loading={false} error={false} signedOut={false} onLogin={vi.fn()} onLogout={vi.fn()}
    /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("link", { name: "View details for 1 Main St" }));
    expect(window.location.pathname).toBe("/assets/7");
    expect(await screen.findByRole("button", { name: "Save fees" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Back to assets" }));
    expect(await screen.findByRole("link", { name: "View details for 1 Main St" })).toBeInTheDocument();
    act(() => {
      window.history.replaceState({}, "", "/assets/7");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(await screen.findByRole("button", { name: "Save fees" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add fee change" }));
    act(() => {
      window.history.replaceState({}, "", "/assets/8");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByText("2 Main St")).toBeInTheDocument();
    expect(screen.queryByLabelText("Fee 1 per month (EUR)")).not.toBeInTheDocument();
    act(() => {
      window.history.replaceState({}, "", "/assets/invalid");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByRole("heading", { name: "Asset not found" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Back to assets" }));
    fireEvent.click(screen.getByRole("link", { name: "Add asset" }));
    expect(window.location.pathname).toBe("/assets/new");
    expect(screen.getByRole("heading", { name: "Add asset", level: 1 })).toBeInTheDocument();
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
