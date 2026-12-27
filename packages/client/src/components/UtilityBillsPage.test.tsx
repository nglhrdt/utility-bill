import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UtilityBillsPage } from "./UtilityBillsPage";

const asset = { id: 7, type: "house", postalAddress: "1 Main St", landlordId: null, tenantId: 1, landlordName: "Alice", tenantName: "Bob", feeChanges: [] };
const bills = [
  { assetId: 7, year: 2025, positions: [{ category: "Water", amountCents: 50000 }], feeChanges: [{ month: 1, amountCents: 1000 }], allocableCents: 50000, nonAllocableCents: 0, totalCents: 50000, paidCents: 12000, balanceCents: 38000 },
  { assetId: 7, year: 2024, positions: [{ category: "water", amountCents: 40000 }], feeChanges: [{ month: 1, amountCents: 1000 }], allocableCents: 40000, nonAllocableCents: 0, totalCents: 40000, paidCents: 12000, balanceCents: 28000 }
];

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><UtilityBillsPage accessToken="token" /></QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("UtilityBillsPage", () => {
  it("compares category amounts across years and edits positions", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/assets") return new Response(JSON.stringify([asset]));
      if (init?.method === "PUT") return new Response(JSON.stringify(bills[0]));
      return new Response(JSON.stringify(bills));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    const row = (await screen.findByRole("rowheader", { name: "Water" })).closest("tr");
    expect(row).not.toBeNull();
    expect(within(row!).getByText("€500.00")).toBeInTheDocument();
    expect(within(row!).getByText("€400.00")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit 2025" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/utility-bills/7/2025", expect.objectContaining({
      method: "PUT",
      body: JSON.stringify({ positions: bills[0].positions })
    })));
    expect(await screen.findByRole("heading", { name: "Add utility bill" })).toBeInTheDocument();
  });

  it("copies all positions into an editable new bill without changing the source", async () => {
    const source = { ...bills[0], positions: [
      { category: "Water", amountCents: 50001 },
      { category: "Heating", amountCents: 12345 }
    ] };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/assets") return new Response(JSON.stringify([asset]));
      if (init?.method === "POST") return new Response(JSON.stringify(source), { status: 201 });
      return new Response(JSON.stringify([source, bills[1]]));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    fireEvent.click(await screen.findByRole("button", { name: "Copy 2025" }));
    expect(screen.getByRole("heading", { name: "Copy bill 2025" })).toBeInTheDocument();
    expect(screen.getByLabelText("Year")).toHaveValue(null);
    expect(screen.getByLabelText("Year")).toBeEnabled();
    expect(screen.getByLabelText("Position 1 category")).toHaveValue("Water");
    expect(screen.getByLabelText("Position 1 amount (EUR)")).toHaveValue(500.01);
    expect(screen.getByLabelText("Position 2 category")).toHaveValue("Heating");
    expect(screen.getByLabelText("Position 2 amount (EUR)")).toHaveValue(123.45);
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2026" } });
    fireEvent.change(screen.getByLabelText("Position 1 category"), { target: { value: "Cold water" } });
    fireEvent.change(screen.getByLabelText("Position 2 amount (EUR)"), { target: { value: "150.00" } });
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/utility-bills/7/2026", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ positions: [
        { category: "Cold water", amountCents: 50001 },
        { category: "Heating", amountCents: 15000 }
      ] })
    })));
    expect(await screen.findByRole("heading", { name: "Add utility bill" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit 2025" }));
    expect(screen.getByLabelText("Position 1 category")).toHaveValue("Water");
    expect(screen.getByLabelText("Position 2 amount (EUR)")).toHaveValue(123.45);
  });

  it("can cancel a copy and handles an empty source bill", async () => {
    const emptyBill = { ...bills[0], positions: [] };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/assets" ? [asset] : [emptyBill, bills[1]]))));
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    fireEvent.click(await screen.findByRole("button", { name: "Copy 2024" }));
    expect(screen.getByLabelText("Position 1 category")).toHaveValue("water");
    fireEvent.click(screen.getByRole("button", { name: "Copy 2025" }));
    expect(screen.queryByLabelText("Position 1 category")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel copying" }));
    expect(screen.getByRole("heading", { name: "Add utility bill" })).toBeInTheDocument();
  });

  it("compares chosen years, treating missing positions as zero", async () => {
    const comparisonBills = [
      { ...bills[0], positions: [{ category: "Water", amountCents: 50001 }, { category: "Heating", amountCents: 20000 }], totalCents: 70001, balanceCents: 58001 },
      bills[1],
      { ...bills[1], year: 2020, positions: [{ category: "WATER", amountCents: 70000 }, { category: "Waste", amountCents: 3000 }], totalCents: 73000, paidCents: 18000, balanceCents: 55000 }
    ];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/assets" ? [asset] : comparisonBills))));
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    expect(await screen.findByRole("columnheader", { name: "Difference (2025 − 2024)" })).toBeInTheDocument();
    const from = screen.getByLabelText("From year");
    const to = screen.getByLabelText("To year");
    fireEvent.change(from, { target: { value: "2020" } });
    expect(screen.getByRole("columnheader", { name: "Difference (2025 − 2020)" })).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Water" }).closest("tr")!).getByText("-€199.99")).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Heating" }).closest("tr")!).getByText("+€200.00")).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Waste" }).closest("tr")!).getByText("-€30.00")).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Total costs" }).closest("tr")!).getByText("-€29.99")).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Tenant fees" }).closest("tr")!).getByText("-€60.00")).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Balance (allocable costs − fees)" }).closest("tr")!).getByText("+€30.01")).toBeInTheDocument();
    fireEvent.change(to, { target: { value: "2020" } });
    expect(screen.getByRole("columnheader", { name: "Difference (2020 − 2020)" })).toBeInTheDocument();
    expect(within(screen.getByRole("rowheader", { name: "Water" }).closest("tr")!).getByText("€0.00")).toBeInTheDocument();
  });

  it("explains that another bill is needed for a difference", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/assets" ? [asset] : [bills[0]]))));
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    expect(await screen.findByText("Add another year's bill to compare differences.")).toBeInTheDocument();
    expect(screen.queryByLabelText("From year")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit 2025" })).toBeInTheDocument();
  });

  it("reports duplicate years", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/assets") return new Response(JSON.stringify([asset]));
      if (init?.method === "POST") return new Response(null, { status: 409 });
      return new Response(JSON.stringify([]));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    expect(await screen.findByText("No utility bills have been added for this asset.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2025" } });
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already exists");
  });

  it("creates a bill with positions using asset fees", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/assets") return new Response(JSON.stringify([asset]));
      if (init?.method === "POST") return new Response(JSON.stringify(bills[0]), { status: 201 });
      return new Response(JSON.stringify([]));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    await screen.findByText("No utility bills have been added for this asset.");
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2025" } });
    fireEvent.click(screen.getByRole("button", { name: "Add position" }));
    fireEvent.change(screen.getByLabelText("Position 1 category"), { target: { value: "Water" } });
    fireEvent.change(screen.getByLabelText("Position 1 amount (EUR)"), { target: { value: "500.01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/utility-bills/7/2025", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ positions: [{ category: "Water", amountCents: 50001 }] })
    })));
  });

  it("keeps both tabs independent and saves their costs together", async () => {
      const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/assets") return new Response(JSON.stringify([asset]));
        if (init?.method === "POST") return new Response(JSON.stringify(bills[0]), { status: 201 });
        return new Response(JSON.stringify([]));
      });
      vi.stubGlobal("fetch", fetchMock);
      renderPage();
      fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
      await screen.findByText("No utility bills have been added for this asset.");
      fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2025" } });
      fireEvent.click(screen.getByRole("button", { name: "Add position" }));
      fireEvent.change(screen.getByLabelText("Position 1 category"), { target: { value: "Water" } });
      fireEvent.change(screen.getByLabelText("Position 1 amount (EUR)"), { target: { value: "10.50" } });
      fireEvent.mouseDown(screen.getByRole("tab", { name: "Non-allocable costs" }), { button: 0 });
      fireEvent.click(screen.getByRole("button", { name: "Add position" }));
      fireEvent.change(screen.getByLabelText("Position 1 category"), { target: { value: "Water" } });
      fireEvent.change(screen.getByLabelText("Position 1 amount (EUR)"), { target: { value: "5.25" } });
      fireEvent.click(screen.getByRole("button", { name: "Add sub-position to position 1" }));
      fireEvent.change(screen.getByLabelText("Position 1 sub-position 1 category"), { target: { value: "Repair" } });
      expect(screen.getByText("Allocable costs: €10.50")).toBeInTheDocument();
      expect(screen.getByText("Non-allocable costs: €5.25")).toBeInTheDocument();
      expect(screen.getByText("Total costs: €15.75")).toBeInTheDocument();
      fireEvent.mouseDown(screen.getByRole("tab", { name: "Allocable costs" }), { button: 0 });
      expect(screen.getByLabelText("Position 1 amount (EUR)")).toHaveValue(10.5);
      fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/utility-bills/7/2025", expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ positions: [
          { category: "Water", amountCents: 1050 },
          { category: "Water", amountCents: 525, nonAllocable: true, subPositions: [{ category: "Repair", amountCents: 525 }] }
        ] })
      })));
  });

  it("compares, edits and copies non-allocable positions separately", async () => {
      const mixedBill = { ...bills[0], positions: [
        ...bills[0].positions, { category: "Water", amountCents: 5000, nonAllocable: true, subPositions: [{ category: "Repair", amountCents: 3000 }] }
      ], nonAllocableCents: 5000, totalCents: 55000 };
      vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/assets" ? [asset] : [mixedBill, bills[1]]))));
      renderPage();
      fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
      const row = (await screen.findByRole("rowheader", { name: "Water (non-allocable)" })).closest("tr")!;
      expect(within(row).getByText("€50.00")).toBeInTheDocument();
      expect(within(row).getByText("+€50.00")).toBeInTheDocument();
      expect(within(screen.getByRole("rowheader", { name: "Non-allocable costs" }).closest("tr")!).getByText("+€50.00")).toBeInTheDocument();
      for (const action of ["Edit 2025", "Copy 2025"]) {
        fireEvent.click(screen.getByRole("button", { name: action }));
        fireEvent.mouseDown(screen.getByRole("tab", { name: "Non-allocable costs" }), { button: 0 });
        expect(screen.getByLabelText("Position 1 amount (EUR)")).toHaveValue(50);
        expect(screen.getByLabelText("Position 1 sub-position 1 category")).toHaveValue("Repair");
      }
  });

  it("validates positions on the inactive tab before saving", async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/assets" ? [asset] : [])));
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    await screen.findByText("No utility bills have been added for this asset.");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Non-allocable costs" }), { button: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Add position" }));
    expect(screen.getByText("Total costs: —")).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Allocable costs" }), { button: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Use a valid year");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("defaults each sub-position to the unassigned amount and saves allocations", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/assets") return new Response(JSON.stringify([asset]));
      if (init?.method === "POST") return new Response(JSON.stringify(bills[0]), { status: 201 });
      return new Response(JSON.stringify([]));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    await screen.findByText("No utility bills have been added for this asset.");
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2025" } });
    fireEvent.click(screen.getByRole("button", { name: "Add position" }));
    fireEvent.change(screen.getByLabelText("Position 1 category"), { target: { value: "Water" } });
    fireEvent.change(screen.getByLabelText("Position 1 amount (EUR)"), { target: { value: "100.01" } });
    fireEvent.click(screen.getByRole("button", { name: "Add sub-position to position 1" }));
    expect(screen.getByLabelText("Position 1 sub-position 1 amount (EUR)")).toHaveValue(100.01);
    fireEvent.change(screen.getByLabelText("Position 1 sub-position 1 category"), { target: { value: "Cold" } });
    fireEvent.change(screen.getByLabelText("Position 1 sub-position 1 amount (EUR)"), { target: { value: "40.02" } });
    expect(screen.getByText("Unassigned: €59.99")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add sub-position to position 1" }));
    expect(screen.getByLabelText("Position 1 sub-position 2 amount (EUR)")).toHaveValue(59.99);
    fireEvent.change(screen.getByLabelText("Position 1 sub-position 2 category"), { target: { value: "Warm" } });
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/utility-bills/7/2025", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ positions: [{ category: "Water", amountCents: 10001, subPositions: [
        { category: "Cold", amountCents: 4002 }, { category: "Warm", amountCents: 5999 }
      ] }] })
    })));
  });

  it("rejects over-allocation and duplicate sub-position names and restores amounts on removal", async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/assets" ? [asset] : [])));
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    await screen.findByText("No utility bills have been added for this asset.");
    fireEvent.click(screen.getByRole("button", { name: "Add position" }));
    fireEvent.change(screen.getByLabelText("Position 1 category"), { target: { value: "Water" } });
    fireEvent.change(screen.getByLabelText("Position 1 amount (EUR)"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Add sub-position to position 1" }));
    fireEvent.change(screen.getByLabelText("Position 1 sub-position 1 category"), { target: { value: "Cold" } });
    fireEvent.change(screen.getByLabelText("Position 1 sub-position 1 amount (EUR)"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Add sub-position to position 1" }));
    fireEvent.change(screen.getByLabelText("Position 1 sub-position 2 category"), { target: { value: "cold" } });
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Sub-position names must be unique");
    fireEvent.change(screen.getByLabelText("Position 1 sub-position 2 category"), { target: { value: "Warm" } });
    fireEvent.change(screen.getByLabelText("Position 1 amount (EUR)"), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    expect(screen.getByRole("alert")).toHaveTextContent("amounts must not exceed");
    expect(screen.getByRole("button", { name: "Add sub-position to position 1" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Remove position 1 sub-position 2" }));
    expect(screen.getByText("Unassigned: €4.00")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("compares, edits and copies saved sub-positions", async () => {
    const splitBill = { ...bills[0], positions: [{ category: "Water", amountCents: 50000, subPositions: [{ category: "Cold", amountCents: 20000 }] }] };
    const otherBill = { ...bills[1], positions: [{ category: "water", amountCents: 40000, subPositions: [{ category: "cold", amountCents: 15000 }] }] };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/assets" ? [asset] : [splitBill, otherBill]))));
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    const row = (await screen.findByRole("rowheader", { name: "↳ Cold" })).closest("tr")!;
    expect(within(row).getByText("€200.00")).toBeInTheDocument();
    expect(within(row).getByText("€150.00")).toBeInTheDocument();
    expect(within(row).getByText("+€50.00")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit 2025" }));
    expect(screen.getByLabelText("Position 1 sub-position 1 category")).toHaveValue("Cold");
    expect(screen.getByLabelText("Position 1 sub-position 1 amount (EUR)")).toHaveValue(200);
    fireEvent.click(screen.getByRole("button", { name: "Copy 2025" }));
    expect(screen.getByLabelText("Position 1 sub-position 1 category")).toHaveValue("Cold");
    expect(screen.getByLabelText("Position 1 sub-position 1 amount (EUR)")).toHaveValue(200);
  });

  it("rejects duplicate categories without submitting", async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/assets" ? [asset] : [])));
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    await screen.findByText("No utility bills have been added for this asset.");
    fireEvent.click(screen.getByRole("button", { name: "Add position" }));
    fireEvent.click(screen.getByRole("button", { name: "Add position" }));
    fireEvent.change(screen.getByLabelText("Position 1 category"), { target: { value: "Water" } });
    fireEvent.change(screen.getByLabelText("Position 1 amount (EUR)"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Position 2 category"), { target: { value: "water" } });
    fireEvent.change(screen.getByLabelText("Position 2 amount (EUR)"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Create bill" }));
    expect(screen.getByRole("alert")).toHaveTextContent("unique position names");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reports when bills cannot be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/api/assets"
      ? new Response(JSON.stringify([asset]))
      : new Response(null, { status: 500 })));
    renderPage();
    fireEvent.change(await screen.findByLabelText("Asset"), { target: { value: "7" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load bills");
    expect(screen.queryByRole("button", { name: "Create bill" })).not.toBeInTheDocument();
  });
});
