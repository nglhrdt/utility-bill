import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { UtilityBill } from "@utility-bill/shared";
import { afterEach, describe, expect, it } from "vitest";
import { ComparisonCharts } from "./ComparisonCharts";

const bills: UtilityBill[] = [
  {
    assetId: 7, year: 2025,
    positions: [
      { category: "Water", amountCents: 50001, subPositions: [{ category: "Cold", amountCents: 10001 }] },
      { category: "Water", amountCents: 0, nonAllocable: true }
    ],
    allocableCents: 50001, nonAllocableCents: 0, totalCents: 50001, paidCents: 0, balanceCents: 50001
  },
  {
    assetId: 7, year: 2024,
    positions: [{ category: "water", amountCents: 40000 }],
    allocableCents: 40000, nonAllocableCents: 0, totalCents: 40000, paidCents: 0, balanceCents: 40000
  },
  {
    assetId: 7, year: 2020, positions: [],
    allocableCents: 0, nonAllocableCents: 0, totalCents: 0, paidCents: 0, balanceCents: 0
  }
];

afterEach(cleanup);

describe("ComparisonCharts", () => {
  it("compares case-insensitive positions and distinguishes missing values and zero", () => {
    render(<ComparisonCharts bills={bills} />);
    const water = within(screen.getByRole("list", { name: "Water values" }));
    expect(water.getByText("2020: Not recorded")).toBeInTheDocument();
    expect(water.getByText("2024: €400.00")).toBeInTheDocument();
    expect(water.getByText("2025: €500.01")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Water (non-allocable) values" })).getByText("2025: €0.00")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Water → Cold values" })).getByText("2025: €100.01")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(6);
  });

  it("filters charts by any selection of years and positions and handles empty selections", () => {
    render(<ComparisonCharts bills={bills} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "2024" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Water → Cold" }));
    expect(within(screen.getByRole("list", { name: "Water values" })).queryByText("2024: €400.00")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Water → Cold chart" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Water" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Water (non-allocable)" }));
    expect(screen.getByText("Select at least one position to display charts.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "2020" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "2025" }));
    expect(screen.getByText("Select at least one year to display charts.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Water" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "2024" }));
    expect(within(screen.getByRole("list", { name: "Water values" })).getByText("2024: €400.00")).toBeInTheDocument();
  });

  it("handles bills without positions and includes newly added years and positions", () => {
    const { rerender } = render(<ComparisonCharts bills={[bills[2]]} />);
    expect(screen.getByText("No positions are available to chart.")).toBeInTheDocument();
    rerender(<ComparisonCharts bills={bills} />);
    expect(screen.getByRole("checkbox", { name: "2025" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Water" })).toBeChecked();
    expect(screen.getByRole("list", { name: "Water values" })).toBeInTheDocument();
  });
});
