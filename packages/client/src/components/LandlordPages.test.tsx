import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AddLandlordPage, LandlordListPage } from "./LandlordPages";

function renderPage(page: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LandlordListPage", () => {
  it("shows loading, then landlord cards", async () => {
    let resolveFetch: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { resolveFetch = resolve; })));
    renderPage(<LandlordListPage accessToken="token" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    resolveFetch(new Response(JSON.stringify([{ id: 1, name: "Ada", email: "ada@example.com", postalAddress: "1 Main St\nTown" }])));
    expect(await screen.findByRole("heading", { name: "Ada" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ada@example.com" })).toHaveAttribute("href", "mailto:ada@example.com");
    expect(screen.getByText(/1 Main St/)).toHaveTextContent("Town");
    expect(fetch).toHaveBeenCalledWith("/api/landlords", { headers: { Authorization: "Bearer token" } });
  });

  it("shows an empty state", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("[]")));
    renderPage(<LandlordListPage accessToken="token" />);
    expect(await screen.findByText(/No landlords/)).toBeInTheDocument();
  });

  it("shows an error when loading fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    renderPage(<LandlordListPage accessToken="token" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load landlords");
  });
});

describe("AddLandlordPage", () => {
  function fillForm() {
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText("Postal address"), { target: { value: "1 Main St\nTown" } });
    fireEvent.click(screen.getByRole("button", { name: "Add landlord" }));
  }

  it("submits landlord details and navigates after success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 1 }))));
    const onCreated = vi.fn();
    renderPage(<AddLandlordPage accessToken="token" onCreated={onCreated} />);
    fillForm();
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
    expect(fetch).toHaveBeenCalledWith("/api/landlords", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ name: "Ada", email: "ada@example.com", postalAddress: "1 Main St\nTown" })
    }));
  });

  it("keeps entered details and reports save errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    const onCreated = vi.fn();
    renderPage(<AddLandlordPage accessToken="token" onCreated={onCreated} />);
    fillForm();
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to add landlord");
    expect(screen.getByLabelText("Name")).toHaveValue("Ada");
    expect(onCreated).not.toHaveBeenCalled();
  });
});
