import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssetsPage } from "./AssetsPage";

const users = [
  { id: null, name: "Alice", email: "alice@example.com", postalAddress: null, isSelf: true },
  { id: 7, name: "Bob", email: "bob@example.com", postalAddress: "Address", isSelf: false }
];

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><AssetsPage accessToken="token" /></QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AssetsPage", () => {
  it("edits and saves dated fee changes on an asset", async () => {
    const asset = {
      id: 1, type: "house", postalAddress: "1 Main St", landlordId: null, tenantId: 7,
      landlordName: "Alice", tenantName: "Bob", feeChanges: [{ year: 2024, month: 12, amountCents: 1000 }]
    };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/users") return new Response(JSON.stringify(users));
      if (init?.method === "PUT") return new Response(null, { status: 204 });
      return new Response(JSON.stringify([asset]));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    expect(await screen.findByLabelText("Fee 1 per month (EUR)")).toHaveValue(10);
    fireEvent.click(screen.getByRole("button", { name: "Add fee change" }));
    fireEvent.change(screen.getByLabelText("Fee 2 starting year"), { target: { value: "2025" } });
    fireEvent.change(screen.getByLabelText("Fee 2 starting month"), { target: { value: "7" } });
    fireEvent.change(screen.getByLabelText("Fee 2 per month (EUR)"), { target: { value: "15.25" } });
    fireEvent.click(screen.getByRole("button", { name: "Save fees" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/assets/1/fees", expect.objectContaining({
      method: "PUT",
      body: JSON.stringify({ feeChanges: [{ year: 2024, month: 12, amountCents: 1000 }, { year: 2025, month: 7, amountCents: 1525 }] })
    })));
  });

  it("creates an apartment using the signed-in user and a personal user", async () => {
    const created = {
      id: 1, type: "apartment", postalAddress: "1 Main St", landlordId: null, tenantId: 7,
      landlordName: "Alice", tenantName: "Bob", feeChanges: []
    };
    let saved = false;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/users") return new Response(JSON.stringify(users));
      if (init?.method === "POST") {
        saved = true;
        return new Response(JSON.stringify(created), { status: 201 });
      }
      return new Response(JSON.stringify(saved ? [created] : []));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    expect(await screen.findByText("No assets have been added yet.")).toBeInTheDocument();
    await screen.findAllByRole("option", { name: /Alice/ });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "apartment" } });
    fireEvent.change(screen.getByLabelText("Postal address"), { target: { value: "1 Main St" } });
    fireEvent.change(screen.getByLabelText("Landlord"), { target: { value: "self" } });
    fireEvent.change(screen.getByLabelText("Tenant"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Add asset" }));
    expect(await screen.findByText("Landlord: Alice")).toBeInTheDocument();
    expect(screen.getByText("Tenant: Bob")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Apartment" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/assets", expect.objectContaining({
      method: "POST",
      headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
      body: JSON.stringify({ type: "apartment", postalAddress: "1 Main St", landlordId: null, tenantId: 7 })
    }));
    await waitFor(() => expect(screen.getByLabelText("Postal address")).toHaveValue(""));
  });

  it("rejects the same user in both roles without submitting", async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/users" ? users : [])));
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    await screen.findAllByRole("option", { name: /Bob/ });
    fireEvent.change(screen.getByLabelText("Postal address"), { target: { value: "Address" } });
    fireEvent.change(screen.getByLabelText("Landlord"), { target: { value: "7" } });
    fireEvent.change(screen.getByLabelText("Tenant"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Add asset" }));
    expect(screen.getByRole("alert")).toHaveTextContent("must be different");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("explains when another user is needed", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/users" ? users.slice(0, 1) : []))));
    renderPage();
    expect(await screen.findByText(/Add another user/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add asset" })).toBeDisabled();
  });

  it("reports when users cannot be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/api/users"
      ? new Response(null, { status: 500 })
      : new Response(JSON.stringify([]))));
    renderPage();
    expect(await screen.findByText(/Unable to load users for asset creation/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add asset" })).not.toBeInTheDocument();
  });

  it("reports loading and creation errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/users") return new Response(JSON.stringify(users));
      if (init?.method === "POST") return new Response(null, { status: 400 });
      return new Response(null, { status: 500 });
    }));
    renderPage();
    expect(await screen.findByText(/Unable to load assets/)).toBeInTheDocument();
    await screen.findAllByRole("option", { name: /Alice/ });
    fireEvent.change(screen.getByLabelText("Postal address"), { target: { value: "Address" } });
    fireEvent.change(screen.getByLabelText("Landlord"), { target: { value: "self" } });
    fireEvent.change(screen.getByLabelText("Tenant"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Add asset" }));
    expect(await screen.findByText(/Unable to add asset/)).toBeInTheDocument();
  });
});
