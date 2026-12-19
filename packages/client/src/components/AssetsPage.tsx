import { useState, type FormEvent } from "react";
import type { CreateAsset, UserListEntry } from "@utility-bill/shared";
import { useAssets, useCreateAsset } from "../hooks/useAssets";
import { useUsers } from "../hooks/useUsers";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

export function AssetsPage({ accessToken }: { accessToken: string }) {
  const assets = useAssets(accessToken);
  const users = useUsers(accessToken);

  return (
    <div className="page-content">
      <h1>Assets</h1>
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
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {users.isLoading && <p role="status">Loading users...</p>}
      {users.isError && <p role="alert" className="text-error">Unable to load users for asset creation. Please try again.</p>}
      {users.data && <CreateAssetForm accessToken={accessToken} users={users.data} />}
    </div>
  );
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
          <Button type="submit" disabled={create.isPending || users.length < 2}>{create.isPending ? "Adding..." : "Add asset"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
