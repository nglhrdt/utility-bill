import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthPage } from "./AuthPage";

const assets = [
  { id: 7, type: "house", postalAddress: "1 Main St", landlordId: null, tenantId: 1, landlordName: "Alice", tenantName: "Bob", feeChanges: [] },
  { id: 8, type: "apartment", postalAddress: "2 Main St", landlordId: null, tenantId: 1, landlordName: "Alice", tenantName: "Bob", feeChanges: [] }
];
const bill = {
  assetId: 7, year: 2025,
  positions: [
    { category: "Water", amountCents: 50000, subPositions: [{ category: "Cold water", amountCents: 20000 }] },
    { category: "Repairs", amountCents: 10000, nonAllocable: true }
  ],
  allocableCents: 50000, nonAllocableCents: 10000, totalCents: 60000, paidCents: 12000, balanceCents: 38000
};

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><AuthPage
    user={{ sub: "1", name: "Ada", email: null }} accessToken="token"
    loading={false} error={false} signedOut={false} onLogin={vi.fn()} onLogout={vi.fn()}
  /></QueryClientProvider>);
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => Object.assign(new EventTarget(), { matches: false })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("bill overview and details", () => {
  it("lists bills across assets and navigates to the selected details and back", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/assets") return new Response(JSON.stringify(assets));
      if (url === "/api/utility-bills/7") return new Response(JSON.stringify([bill]));
      if (url === "/api/utility-bills/8") return new Response(JSON.stringify([{ ...bill, assetId: 8, year: 2024 }]));
      if (url.endsWith("/documents")) return new Response(JSON.stringify([]));
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp();

    const link = await screen.findByRole("link", { name: "View bill 2025 for 1 Main St" });
    expect(screen.getByRole("link", { name: "View bill 2024 for 2 Main St" })).toHaveAttribute("href", "/utility-bills/8/2024");
    expect(link).toHaveAttribute("href", "/utility-bills/7/2025");
    expect(fetchMock).toHaveBeenCalledWith("/api/utility-bills/7", { headers: { Authorization: "Bearer token" } });
    fireEvent.click(link);
    expect(window.location.pathname).toBe("/utility-bills/7/2025");
    expect(await screen.findByRole("heading", { name: "Utility bill 2025" })).toBeInTheDocument();
    expect(screen.getByText("Water: €500.00")).toBeInTheDocument();
    expect(screen.getByText("Cold water: €200.00")).toBeInTheDocument();
    expect(screen.getByText("Repairs (non-allocable): €100.00")).toBeInTheDocument();
    expect(screen.getByText("Balance (allocable costs − fees): €380.00")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Back to utility bills" }));
    expect(await screen.findByRole("link", { name: "View bill 2025 for 1 Main St" })).toBeInTheDocument();
    act(() => {
      window.history.replaceState({}, "", "/utility-bills/8/2024");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(await screen.findByRole("heading", { name: "Utility bill 2024" })).toBeInTheDocument();
  });

  it("loads a direct detail URL and shows a missing year", async () => {
    window.history.replaceState({}, "", "/utility-bills/7/2023");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/assets" ? assets : [bill]))));
    renderApp();
    expect(await screen.findByRole("heading", { name: "Utility bill not found" })).toBeInTheDocument();
  });

  it("loads a direct detail URL with no positions", async () => {
    window.history.replaceState({}, "", "/utility-bills/7/2025");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(
      url === "/api/assets" ? assets : url.endsWith("/documents") ? [] : [{ ...bill, positions: [] }]
    ))));
    renderApp();
    expect(await screen.findByRole("heading", { name: "Utility bill 2025" })).toBeInTheDocument();
    expect(screen.getByText("No positions have been added.")).toBeInTheDocument();
  });

  it("does not fetch bills for an inaccessible asset or malformed route", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(assets)));
    vi.stubGlobal("fetch", fetchMock);
    window.history.replaceState({}, "", "/utility-bills/99/2025");
    renderApp();
    expect(await screen.findByRole("heading", { name: "Utility bill not found" })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/utility-bills/99", expect.anything());
    act(() => {
      window.history.replaceState({}, "", "/utility-bills/7/not-a-year");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByRole("heading", { name: "Utility bill not found" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports partial failures without claiming the list is empty", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url === "/api/assets") return new Response(JSON.stringify(assets));
      if (url === "/api/utility-bills/7") return new Response(JSON.stringify([bill]));
      return new Response(null, { status: 500 });
    }));
    renderApp();
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load all utility bills");
    expect(await screen.findByRole("link", { name: "View bill 2025 for 1 Main St" })).toBeInTheDocument();
    expect(screen.queryByText("No utility bills have been added yet.")).not.toBeInTheDocument();
  });

  it("shows loading, empty, and detail failure states", async () => {
    let resolveAssets!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { resolveAssets = resolve; })));
    renderApp();
    expect(screen.getByRole("status")).toHaveTextContent("Loading utility bills");
    await act(async () => resolveAssets(new Response(JSON.stringify([]))));
    expect(await screen.findByText("No utility bills have been added yet.")).toBeInTheDocument();
    cleanup();

    window.history.replaceState({}, "", "/utility-bills/7/2025");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/api/assets"
      ? new Response(JSON.stringify(assets)) : new Response(null, { status: 500 })));
    renderApp();
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load utility bill");
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Back to utility bills" })).toBeInTheDocument();
  });
});
