import { useState } from "react";
import type { UtilityBill } from "@utility-bill/shared";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { ChartContainer, type ChartConfig } from "./ui/chart";
import { FieldLegend, FieldSet } from "./ui/field";

const chartConfig = {
  amount: { label: "Amount", color: "var(--chart-3)" }
} satisfies ChartConfig;
const euros = (cents: number) => new Intl.NumberFormat("en", { style: "currency", currency: "EUR" }).format(cents / 100);
const normalized = (category: string) => category.toLocaleLowerCase("en-US");

type ChartPosition = {
  key: string;
  name: string;
  value: (bill: UtilityBill) => number | undefined;
};

function positionsFor(bills: UtilityBill[]): ChartPosition[] {
  const positions = new Map<string, ChartPosition>();
  for (const bill of bills) for (const position of bill.positions) {
    const category = normalized(position.category);
    const nonAllocable = !!position.nonAllocable;
    const parentKey = JSON.stringify([nonAllocable, category]);
    const findParent = (item: UtilityBill) => item.positions.find((candidate) =>
      !!candidate.nonAllocable === nonAllocable && normalized(candidate.category) === category);
    const parentName = `${position.category}${nonAllocable ? " (non-allocable)" : ""}`;
    if (!positions.has(parentKey)) positions.set(parentKey, {
      key: parentKey, name: parentName, value: (item) => findParent(item)?.amountCents
    });
    for (const child of position.subPositions ?? []) {
      const childCategory = normalized(child.category);
      const key = JSON.stringify([nonAllocable, category, childCategory]);
      if (!positions.has(key)) positions.set(key, {
        key, name: `${parentName} → ${child.category}`,
        value: (item) => findParent(item)?.subPositions?.find((candidate) => normalized(candidate.category) === childCategory)?.amountCents
      });
    }
  }
  return [...positions.values()];
}

export function ComparisonCharts({ bills }: { bills: UtilityBill[] }) {
  const [excludedYears, setExcludedYears] = useState<number[]>([]);
  const [excludedPositions, setExcludedPositions] = useState<string[]>([]);
  const years = [...bills].sort((a, b) => a.year - b.year);
  const positions = positionsFor(bills);
  const selectedYears = years.filter((bill) => !excludedYears.includes(bill.year));
  const selectedPositions = positions.filter((position) => !excludedPositions.includes(position.key));

  return <Card>
    <CardHeader><CardTitle>Comparison charts</CardTitle></CardHeader>
    <CardContent className="flex flex-col gap-5">
      <FieldSet><FieldLegend>Chart years</FieldLegend>
        <div className="flex flex-wrap gap-4">
          {years.map((bill) => <label key={bill.year} className="flex items-center gap-2">
            <input type="checkbox" checked={!excludedYears.includes(bill.year)} onChange={(event) =>
              setExcludedYears((current) => event.target.checked ? current.filter((year) => year !== bill.year) : [...current, bill.year])} />
            {bill.year}
          </label>)}
        </div>
      </FieldSet>
      <FieldSet><FieldLegend>Chart positions</FieldLegend>
        {positions.length === 0 ? <p>No positions are available to chart.</p> :
          <div className="flex flex-wrap gap-4">
            {positions.map((position) => <label key={position.key} className="flex items-center gap-2">
              <input type="checkbox" checked={!excludedPositions.includes(position.key)} onChange={(event) =>
                setExcludedPositions((current) => event.target.checked ? current.filter((key) => key !== position.key) : [...current, position.key])} />
              {position.name}
            </label>)}
          </div>}
      </FieldSet>
      {selectedYears.length === 0 ? <p>Select at least one year to display charts.</p> :
        positions.length > 0 && selectedPositions.length === 0 ? <p>Select at least one position to display charts.</p> :
        selectedPositions.map((position) => {
          const data = selectedYears.map((bill) => ({ year: bill.year, amount: position.value(bill) ?? null }));
          return <section key={position.key} aria-label={`${position.name} chart`}>
            <h3>{position.name}</h3>
            <ChartContainer config={chartConfig} className="h-64 w-full">
              <BarChart accessibilityLayer data={data} margin={{ left: 12, right: 12 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="year" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} tickFormatter={(value: number) => euros(value)} width={90} />
                <Tooltip formatter={(value) => typeof value === "number" ? euros(value) : "—"} />
                <Bar dataKey="amount" fill="var(--color-amount)" radius={4} />
              </BarChart>
            </ChartContainer>
            <ul aria-label={`${position.name} values`}>
              {data.map((item) => <li key={item.year}>{item.year}: {item.amount === null ? "Not recorded" : euros(item.amount)}</li>)}
            </ul>
          </section>;
        })}
    </CardContent>
  </Card>;
}
