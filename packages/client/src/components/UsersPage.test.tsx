import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UsersPage } from "./UsersPage";

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><UsersPage accessToken="token" /></QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("UsersPage", () => {
  it("loads the signed-in user and saves their postal address", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: null, name: "Alice", email: null, postalAddress: null, isSelf: true }])))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValue(new Response(JSON.stringify([{ id: null, name: "Alice", email: null, postalAddress: "1 Main St", isSelf: true }])));
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expect(await screen.findByText("Alice (you)")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/users", { headers: { Authorization: "Bearer token" } });
    fireEvent.change(screen.getByLabelText("Postal address", { selector: "#own-address" }), { target: { value: "1 Main St" } });
    fireEvent.click(screen.getByRole("button", { name: "Save address" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/me/address", expect.objectContaining({
      method: "PUT", body: JSON.stringify({ postalAddress: "1 Main St" })
    })));
    expect(await screen.findByText("Postal address saved.")).toBeInTheDocument();
  });

  it("creates a user and refreshes the list", async () => {
    const self = { id: null, name: "Alice", email: null, postalAddress: null, isSelf: true };
    const bob = { id: 1, name: "Bob", email: "bob@example.com", postalAddress: "2 Main St", isSelf: false };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([self])))
      .mockResolvedValueOnce(new Response(JSON.stringify(bob), { status: 201 }))
      .mockResolvedValue(new Response(JSON.stringify([self, bob])));
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    await screen.findByText("Alice (you)");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Bob" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "bob@example.com" } });
    fireEvent.change(screen.getByLabelText("Postal address", { selector: "#user-address" }), { target: { value: "2 Main St" } });
    fireEvent.click(screen.getByRole("button", { name: "Add user" }));
    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/users", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ name: "Bob", email: "bob@example.com", postalAddress: "2 Main St" })
    }));
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue(""));
  });

  it("reports loading and mutation failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 500 })));
    renderPage();
    expect(await screen.findByText(/Unable to load users/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Bob" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "bob@example.com" } });
    fireEvent.change(screen.getByLabelText("Postal address"), { target: { value: "Address" } });
    fireEvent.click(screen.getByRole("button", { name: "Add user" }));
    expect(await screen.findByText(/Unable to add user/)).toBeInTheDocument();
  });

  it("reports an address update failure without claiming it was saved", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([
        { id: null, name: "Alice", email: null, postalAddress: null, isSelf: true }
      ])))
      .mockResolvedValue(new Response(null, { status: 500 })));
    renderPage();
    await screen.findByText("Alice (you)");
    fireEvent.change(screen.getByLabelText("Postal address", { selector: "#own-address" }), { target: { value: "Address" } });
    fireEvent.click(screen.getByRole("button", { name: "Save address" }));
    expect(await screen.findByText(/Unable to save your postal address/)).toBeInTheDocument();
    expect(screen.queryByText("Postal address saved.")).not.toBeInTheDocument();
  });
});
