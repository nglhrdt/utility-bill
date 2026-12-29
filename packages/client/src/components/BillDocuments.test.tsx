import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BillDocuments } from "./BillDocuments";

const documentsUrl = "/api/assets/7/documents";
const stored = { id: 3, title: "Statement 2025", created: "2026-01-02T00:00:00Z", url: "https://docs.example/documents/3/details" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const failure = (message: string) => json({ error: { code: "ERROR", message } }, 502);

function renderDocuments(handler: (url: string) => Response) {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => handler(url));
  vi.stubGlobal("fetch", fetchMock);
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><BillDocuments accessToken="token" assetId={7} year={2025} /></QueryClientProvider>);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("BillDocuments", () => {
  it("shows loading and then links to the asset's documents", async () => {
    renderDocuments(() => json([stored]));
    expect(screen.getByRole("status")).toHaveTextContent("Loading documents");
    expect(await screen.findByRole("link", { name: "Statement 2025" })).toHaveAttribute("href", stored.url);
    expect(screen.getByText("(2026-01-02)", { exact: false })).toBeInTheDocument();
  });

  it("downloads the PDF with the access token", async () => {
    URL.createObjectURL = vi.fn(() => "blob:pdf");
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const fetchMock = renderDocuments((url) => url === documentsUrl ? json([]) : new Response("%PDF"));
    fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    await vi.waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:pdf"));
    expect(click).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith("/api/utility-bills/7/2025/pdf", { method: "GET", headers: { Authorization: "Bearer token" } });
  });

  it("sends the PDF to Paperless and reloads the documents", async () => {
    const fetchMock = renderDocuments((url) => url === documentsUrl ? json([]) : json({ taskId: "task" }, 202));
    expect(await screen.findByText("No documents in Paperless yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Send PDF to Paperless" }));
    expect(await screen.findByText(/Sent to Paperless/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/utility-bills/7/2025/paperless", expect.objectContaining({ method: "POST" }));
    await vi.waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === documentsUrl)).toHaveLength(2));
  });

  it("shows API errors for loading and sending", async () => {
    renderDocuments((url) => failure(url === documentsUrl ? "Paperless is not configured" : "Add a postal address"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Paperless is not configured");
    fireEvent.click(screen.getByRole("button", { name: "Send PDF to Paperless" }));
    expect(await screen.findByText("Add a postal address")).toBeInTheDocument();
  });

  it("uses a fallback message when the error has no body", async () => {
    renderDocuments((url) => url === documentsUrl ? json([]) : new Response("", { status: 500 }));
    fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to create the PDF.");
  });
});
