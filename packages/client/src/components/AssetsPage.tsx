import { useId, useState, type FormEvent, type MouseEvent } from "react";
import type { Asset, CreateAsset, UserListEntry } from "@utility-bill/shared";
import { useAssets, useCreateAsset, useSaveAssetFees } from "../hooks/useAssets";
import { useUsers } from "../hooks/useUsers";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "./ui/field";
import { Input } from "./ui/input";
import { NativeSelect, NativeSelectOption } from "./ui/native-select";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Navigate = (event: MouseEvent<HTMLAnchorElement>, destination: string) => void;

export function AssetsPage({ accessToken, navigate }: { accessToken: string; navigate: Navigate }) {
  const assets = useAssets(accessToken);

  return (
    <div className="page-content">
      <h1>Assets</h1>
      <a href="/assets/new" onClick={(event) => navigate(event, "/assets/new")}>Add asset</a>
      {assets.isLoading && <p role="status">Loading assets...</p>}
      {assets.isError && <p role="alert" className="text-error">Unable to load assets. Please try again.</p>}
      {assets.data?.length === 0 && <p className="text-muted">No assets have been added yet.</p>}
      {assets.data && (
        <div className="assets-grid">
          {assets.data.map((asset) => (
            <Card key={asset.id}>
              <CardHeader><CardTitle>{asset.type === "house" ? "House" : "Apartment"}</CardTitle></CardHeader>
              <CardContent>
                <p className="postal-address">{asset.postalAddress}</p>
                <p>Landlord: {asset.landlordName}</p>
                <p>Tenant: {asset.tenantName}</p>
                <a href={`/assets/${asset.id}`} aria-label={`View details for ${asset.postalAddress}`} onClick={(event) => navigate(event, `/assets/${asset.id}`)}>View details</a>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AssetDetailPage({ accessToken, assetId, navigate }: { accessToken: string; assetId: number; navigate: Navigate }) {
  const assets = useAssets(accessToken);
  const asset = assets.data?.find((item) => item.id === assetId);

  return <div className="page-content">
    <a href="/assets" onClick={(event) => navigate(event, "/assets")}>Back to assets</a>
    {assets.isLoading && <p role="status">Loading asset...</p>}
    {assets.isError && <p role="alert" className="text-error">Unable to load asset. Please try again.</p>}
    {assets.data && !asset && <h1>Asset not found</h1>}
    {asset && <>
      <h1>{asset.type === "house" ? "House" : "Apartment"}</h1>
      <p className="postal-address">{asset.postalAddress}</p>
      <p>Landlord: {asset.landlordName}</p>
      <p>Tenant: {asset.tenantName}</p>
      <Card><CardHeader><CardTitle>Monthly tenant fees</CardTitle></CardHeader><CardContent>
        <AssetFees key={`${asset.id}-${JSON.stringify(asset.feeChanges)}`} asset={asset} accessToken={accessToken} />
      </CardContent></Card>
    </>}
  </div>;
}

export function CreateAssetPage({ accessToken, navigate }: { accessToken: string; navigate: Navigate }) {
  const users = useUsers(accessToken);
  return <div className="page-content">
    <a href="/assets" onClick={(event) => navigate(event, "/assets")}>Back to assets</a>
    <h1>Add asset</h1>
    {users.isLoading && <p role="status">Loading users...</p>}
    {users.isError && <p role="alert" className="text-error">Unable to load users for asset creation. Please try again.</p>}
    {users.data && <CreateAssetForm accessToken={accessToken} users={users.data} />}
  </div>;
}

function AssetFees({ asset, accessToken }: { asset: Asset; accessToken: string }) {
  const id = useId();
  const [fees, setFees] = useState(() => asset.feeChanges.map((fee) => ({
    year: String(fee.year), month: String(fee.month), amount: (fee.amountCents / 100).toFixed(2)
  })));
  const [validation, setValidation] = useState("");
  const save = useSaveAssetFees(accessToken, asset.id);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const changes = fees.map((fee) => {
      const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(fee.amount);
      return {
        year: Number(fee.year),
        month: Number(fee.month),
        amountCents: match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : -1
      };
    }).sort((a, b) => a.year - b.year || a.month - b.month);
    if (changes.some((fee, index) => !Number.isInteger(fee.year) || fee.year < 1900 || fee.year > 9999 ||
      fee.amountCents < 0 || fee.amountCents > 100_000_000 ||
      (index > 0 && fee.year === changes[index - 1].year && fee.month === changes[index - 1].month))) {
      setValidation("Use valid years, unique months, and non-negative EUR amounts with up to two decimals.");
      return;
    }
    setValidation("");
    save.mutate(changes);
  }

  return <form onSubmit={submit}>
    <FieldSet disabled={save.isPending}>
      <FieldLegend>Monthly tenant fees</FieldLegend>
      <p>Each fee applies from its starting month until the next change, including in later years. Months before the first fee count as zero.</p>
      <FieldGroup>
        {fees.map((fee, index) => <FieldGroup key={index}>
          <Field><FieldLabel htmlFor={`${id}-year-${index}`}>Fee {index + 1} starting year</FieldLabel>
            <Input id={`${id}-year-${index}`} type="number" min="1900" max="9999" required value={fee.year} onChange={(event) => setFees(fees.map((item, i) => i === index ? { ...item, year: event.target.value } : item))} />
          </Field>
          <Field><FieldLabel htmlFor={`${id}-month-${index}`}>Fee {index + 1} starting month</FieldLabel>
            <NativeSelect id={`${id}-month-${index}`} value={fee.month} onChange={(event) => setFees(fees.map((item, i) => i === index ? { ...item, month: event.target.value } : item))}>
              {months.map((month, i) => <NativeSelectOption key={month} value={i + 1}>{month}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field><FieldLabel htmlFor={`${id}-amount-${index}`}>Fee {index + 1} per month (EUR)</FieldLabel>
            <Input id={`${id}-amount-${index}`} type="number" min="0" max="1000000" step="0.01" required value={fee.amount} onChange={(event) => setFees(fees.map((item, i) => i === index ? { ...item, amount: event.target.value } : item))} />
          </Field>
          <Button type="button" variant="outline" onClick={() => setFees(fees.filter((_, i) => i !== index))}>Remove fee change {index + 1}</Button>
        </FieldGroup>)}
        <Button type="button" variant="outline" disabled={fees.length >= 1200} onClick={() => setFees([...fees, { year: String(new Date().getFullYear()), month: "1", amount: "" }])}>Add fee change</Button>
        {validation && <p role="alert">{validation}</p>}
        {save.isError && <p role="alert">Unable to save fees. Please try again.</p>}
        {save.isSuccess && <p role="status">Fees saved.</p>}
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving..." : "Save fees"}</Button>
      </FieldGroup>
    </FieldSet>
  </form>;
}

function CreateAssetForm({ accessToken, users }: { accessToken: string; users: UserListEntry[] }) {
  const [type, setType] = useState<CreateAsset["type"]>("house");
  const [postalAddress, setPostalAddress] = useState("");
  const [landlord, setLandlord] = useState("");
  const [tenant, setTenant] = useState("");
  const [samePerson, setSamePerson] = useState(false);
  const create = useCreateAsset(accessToken);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (landlord === tenant) {
      setSamePerson(true);
      return;
    }
    create.mutate({
      type,
      postalAddress,
      landlordId: landlord === "self" ? null : Number(landlord),
      tenantId: tenant === "self" ? null : Number(tenant)
    }, {
      onSuccess: () => {
        setPostalAddress("");
        setLandlord("");
        setTenant("");
      }
    });
  }

  const options = users.map((user) => (
    <option key={user.id ?? "self"} value={user.id === null ? "self" : String(user.id)}>
      {user.name}{user.isSelf ? " (you)" : ""}{user.email ? ` - ${user.email}` : ""}
    </option>
  ));

  return (
    <Card className="add-asset-card">
      <CardHeader><CardTitle>Add asset</CardTitle></CardHeader>
      <CardContent>
        {users.length < 2 && <p className="text-muted">Add another user before creating an asset.</p>}
        <form className="asset-form" onSubmit={submit}>
          <label htmlFor="asset-type">Type</label>
          <select id="asset-type" value={type} onChange={(event) => {
            if (event.target.value === "house" || event.target.value === "apartment") setType(event.target.value);
          }} disabled={create.isPending}>
            <option value="house">House</option>
            <option value="apartment">Apartment</option>
          </select>
          <label htmlFor="asset-address">Postal address</label>
          <textarea id="asset-address" value={postalAddress} onChange={(event) => setPostalAddress(event.target.value)} required maxLength={2000} rows={3} disabled={create.isPending} />
          <label htmlFor="asset-landlord">Landlord</label>
          <select id="asset-landlord" value={landlord} onChange={(event) => { setLandlord(event.target.value); setSamePerson(false); }} required disabled={create.isPending} aria-invalid={samePerson} aria-describedby={samePerson ? "asset-roles-error" : undefined}>
            <option value="">Select a landlord</option>
            {options}
          </select>
          <label htmlFor="asset-tenant">Tenant</label>
          <select id="asset-tenant" value={tenant} onChange={(event) => { setTenant(event.target.value); setSamePerson(false); }} required disabled={create.isPending} aria-invalid={samePerson} aria-describedby={samePerson ? "asset-roles-error" : undefined}>
            <option value="">Select a tenant</option>
            {options}
          </select>
          {samePerson && <p id="asset-roles-error" role="alert" className="text-error">Landlord and tenant must be different users.</p>}
          {create.isError && <p role="alert" className="text-error">Unable to add asset. Check the details and try again.</p>}
          {create.isSuccess && <p role="status">Asset added.</p>}
          <Button type="submit" disabled={create.isPending || users.length < 2}>{create.isPending ? "Adding..." : "Add asset"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
