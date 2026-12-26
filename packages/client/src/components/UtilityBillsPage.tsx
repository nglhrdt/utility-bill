import { useId, useState, type FormEvent } from "react";
import type { SaveUtilityBill, UtilityBill } from "@utility-bill/shared";
import { useAssets } from "../hooks/useAssets";
import { useSaveUtilityBill, useUtilityBills } from "../hooks/useUtilityBills";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "./ui/field";
import { Input } from "./ui/input";
import { NativeSelect, NativeSelectOption } from "./ui/native-select";

const euros = (cents: number) => new Intl.NumberFormat("en", { style: "currency", currency: "EUR" }).format(cents / 100);
const difference = (cents: number) => new Intl.NumberFormat("en", { style: "currency", currency: "EUR", signDisplay: "exceptZero" }).format(cents / 100);
const decimal = (cents: number) => (cents / 100).toFixed(2);

function cents(value: string): number | null {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return result <= 100_000_000 ? result : null;
}

function hasAmount<T extends { amountCents: number | null }>(value: T): value is T & { amountCents: number } {
  return value.amountCents !== null;
}

export function UtilityBillsPage({ accessToken }: { accessToken: string }) {
  const assets = useAssets(accessToken);
  const [assetId, setAssetId] = useState<number | null>(null);
  const bills = useUtilityBills(accessToken, assetId);
  const [selectedBill, setSelectedBill] = useState<{ bill: UtilityBill; editing: boolean } | null>(null);
  const [formKey, setFormKey] = useState(0);

  function resetForm() {
    setSelectedBill(null);
    setFormKey((key) => key + 1);
  }

  return (
    <div className="page-content flex flex-col gap-5">
      <h1>Utility bills</h1>
      {assets.isLoading && <p role="status">Loading assets...</p>}
      {assets.isError && <p role="alert">Unable to load assets. Please try again.</p>}
      {assets.data?.length === 0 && <p>Add an asset before creating a utility bill.</p>}
      {!!assets.data?.length && <Field>
        <FieldLabel htmlFor="bill-asset">Asset</FieldLabel>
        <NativeSelect id="bill-asset" value={assetId ?? ""} onChange={(event) => {
          setAssetId(event.target.value ? Number(event.target.value) : null);
          resetForm();
        }}>
          <NativeSelectOption value="">Select an asset</NativeSelectOption>
          {assets.data.map((asset) => <NativeSelectOption key={asset.id} value={asset.id}>{asset.postalAddress}</NativeSelectOption>)}
        </NativeSelect>
      </Field>}
      {assetId !== null && bills.isLoading && <p role="status">Loading bills...</p>}
      {assetId !== null && bills.isError && <p role="alert">Unable to load bills. Please try again.</p>}
      {assetId !== null && bills.data && <>
        {bills.data.length === 0 ? <p>No utility bills have been added for this asset.</p> :
          <BillComparison key={assetId} bills={bills.data} onSelect={(bill, editing) => { setSelectedBill({ bill, editing }); setFormKey((key) => key + 1); }} />}
        <BillForm key={`${assetId}-${formKey}`} assetId={assetId} accessToken={accessToken} selectedBill={selectedBill} bills={bills.data} onSaved={resetForm} onCancel={resetForm} />
      </>}
    </div>
  );
}

function BillComparison({ bills, onSelect }: { bills: UtilityBill[]; onSelect: (bill: UtilityBill, editing: boolean) => void }) {
  const id = useId();
  const [fromYear, setFromYear] = useState<number | null>(null);
  const [toYear, setToYear] = useState<number | null>(null);
  const orderedBills = [...bills].sort((a, b) => b.year - a.year);
  const from = bills.length > 1 ? orderedBills.find((bill) => bill.year === fromYear) ?? orderedBills[1] : undefined;
  const to = bills.length > 1 ? orderedBills.find((bill) => bill.year === toYear) ?? orderedBills[0] : undefined;
  const categories = new Map<string, string>();
  for (const bill of bills) for (const position of bill.positions) {
    const key = position.category.toLocaleLowerCase("en-US");
    if (!categories.has(key)) categories.set(key, position.category);
  }
  return <Card>
    <CardHeader><CardTitle>Compare years</CardTitle></CardHeader>
    <CardContent>
      {from && to ? <>
        <div className="flex flex-col gap-4 sm:flex-row">
          <Field><FieldLabel htmlFor={`${id}-from`}>From year</FieldLabel>
            <NativeSelect id={`${id}-from`} value={from.year} onChange={(event) => setFromYear(Number(event.target.value))}>
              {orderedBills.map((bill) => <NativeSelectOption key={bill.year} value={bill.year}>{bill.year}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field><FieldLabel htmlFor={`${id}-to`}>To year</FieldLabel>
            <NativeSelect id={`${id}-to`} value={to.year} onChange={(event) => setToYear(Number(event.target.value))}>
              {orderedBills.map((bill) => <NativeSelectOption key={bill.year} value={bill.year}>{bill.year}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        </div>
        <p>Difference is to year minus from year; missing positions count as zero.</p>
      </> : <p>Add another year's bill to compare differences.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead><tr><th scope="col">Position</th>{bills.map((bill) => <th key={bill.year} scope="col">{bill.year}</th>)}{from && to && <th scope="col">Difference ({to.year} − {from.year})</th>}</tr></thead>
          <tbody>
            {[...categories].map(([key, name]) => <tr key={key}><th scope="row">{name}</th>{bills.map((bill) => {
              const position = bill.positions.find((item) => item.category.toLocaleLowerCase("en-US") === key);
              return <td key={bill.year}>{position ? euros(position.amountCents) : "—"}</td>;
            })}{from && to && <td>{difference(
              (to.positions.find((position) => position.category.toLocaleLowerCase("en-US") === key)?.amountCents ?? 0) -
              (from.positions.find((position) => position.category.toLocaleLowerCase("en-US") === key)?.amountCents ?? 0)
            )}</td>}</tr>)}
            <tr><th scope="row">Total costs</th>{bills.map((bill) => <td key={bill.year}>{euros(bill.totalCents)}</td>)}{from && to && <td>{difference(to.totalCents - from.totalCents)}</td>}</tr>
            <tr><th scope="row">Tenant fees</th>{bills.map((bill) => <td key={bill.year}>{euros(bill.paidCents)}</td>)}{from && to && <td>{difference(to.paidCents - from.paidCents)}</td>}</tr>
            <tr><th scope="row">Balance (costs − fees)</th>{bills.map((bill) => <td key={bill.year}>{euros(bill.balanceCents)}</td>)}{from && to && <td>{difference(to.balanceCents - from.balanceCents)}</td>}</tr>
            <tr><th scope="row">Edit</th>{bills.map((bill) => <td key={bill.year}><Button type="button" variant="outline" onClick={() => onSelect(bill, true)}>Edit {bill.year}</Button></td>)}{from && to && <td />}</tr>
            <tr><th scope="row">Copy</th>{bills.map((bill) => <td key={bill.year}><Button type="button" variant="outline" onClick={() => onSelect(bill, false)}>Copy {bill.year}</Button></td>)}{from && to && <td />}</tr>
          </tbody>
        </table>
      </div>
      <p>Positive balance: tenant owes; negative balance: tenant credit.</p>
    </CardContent>
  </Card>;
}

type PositionInput = { category: string; amount: string };

function BillForm({ assetId, accessToken, selectedBill, bills, onSaved, onCancel }: {
  assetId: number; accessToken: string; selectedBill: { bill: UtilityBill; editing: boolean } | null; bills: UtilityBill[]; onSaved: () => void; onCancel: () => void;
}) {
  const id = useId();
  const bill = selectedBill?.bill;
  const editing = selectedBill?.editing ?? false;
  const [year, setYear] = useState(editing ? String(bill!.year) : bill ? "" : String(new Date().getFullYear()));
  const [positions, setPositions] = useState<PositionInput[]>(bill?.positions.map((position) => ({ category: position.category, amount: decimal(position.amountCents) })) ?? []);
  const [validation, setValidation] = useState("");
  const save = useSaveUtilityBill(accessToken, assetId);
  const categories = [...new Set(bills.flatMap((item) => item.positions.map((position) => position.category)))];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const positionValues = positions.map((position) => ({ category: position.category.trim(), amountCents: cents(position.amount) }));
    const names = positionValues.map((position) => position.category.toLocaleLowerCase("en-US"));
    if (!/^\d{4}$/.test(year) || Number(year) < 1900 || positionValues.some((p) => !p.category || p.category.length > 100) ||
      !positionValues.every(hasAmount) || new Set(names).size !== names.length) {
      setValidation("Use a valid year, unique position names, and non-negative EUR amounts with up to two decimals.");
      return;
    }
    const input: SaveUtilityBill = {
      positions: positionValues
    };
    setValidation("");
    save.mutate({ year: Number(year), bill: input, editing }, { onSuccess: onSaved });
  }

  return <Card>
    <CardHeader><CardTitle>{editing ? `Edit bill ${bill!.year}` : bill ? `Copy bill ${bill.year}` : "Add utility bill"}</CardTitle></CardHeader>
    <CardContent>
      <form onSubmit={submit}>
        <FieldSet disabled={save.isPending}>
        <FieldGroup>
          <Field><FieldLabel htmlFor={`${id}-year`}>Year</FieldLabel>
            <Input id={`${id}-year`} type="number" min="1900" max="9999" required disabled={editing || save.isPending} value={year} onChange={(event) => setYear(event.target.value)} />
          </Field>
          <FieldSet><FieldLegend>Positions</FieldLegend>
            <datalist id={`${id}-categories`}>{categories.map((name) => <option key={name} value={name} />)}</datalist>
            {positions.map((position, index) => <FieldGroup key={index}>
              <Field><FieldLabel htmlFor={`${id}-category-${index}`}>Position {index + 1} category</FieldLabel>
                <Input id={`${id}-category-${index}`} list={`${id}-categories`} required maxLength={100} value={position.category} onChange={(event) => setPositions(positions.map((p, i) => i === index ? { ...p, category: event.target.value } : p))} />
              </Field>
              <Field><FieldLabel htmlFor={`${id}-amount-${index}`}>Position {index + 1} amount (EUR)</FieldLabel>
                <Input id={`${id}-amount-${index}`} type="number" min="0" max="1000000" step="0.01" required value={position.amount} onChange={(event) => setPositions(positions.map((p, i) => i === index ? { ...p, amount: event.target.value } : p))} />
              </Field>
              <Button type="button" variant="outline" onClick={() => setPositions(positions.filter((_, i) => i !== index))}>Remove position {index + 1}</Button>
            </FieldGroup>)}
            <Button type="button" variant="outline" disabled={positions.length >= 100} onClick={() => setPositions([...positions, { category: "", amount: "" }])}>Add position</Button>
          </FieldSet>
          <p>Tenant fees are managed on the asset and applied automatically.</p>
          {validation && <p role="alert">{validation}</p>}
          {save.isError && <p role="alert">{save.error.message}</p>}
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving..." : editing ? "Save changes" : "Create bill"}</Button>
          {bill && <Button type="button" variant="outline" onClick={onCancel}>{editing ? "Cancel editing" : "Cancel copying"}</Button>}
        </FieldGroup>
        </FieldSet>
      </form>
    </CardContent>
  </Card>;
}
