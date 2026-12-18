import { useState, type FormEvent } from "react";
import { useCreateLandlord, useLandlords } from "../hooks/useLandlords";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

export function LandlordListPage({ accessToken }: { accessToken: string }) {
  const landlords = useLandlords(accessToken);

  return (
    <section className="page-content">
      <h1>Landlords</h1>
      {landlords.isLoading && <p role="status">Loading landlords...</p>}
      {landlords.isError && <p role="alert" className="text-error">Unable to load landlords. Please try again.</p>}
      {landlords.data?.length === 0 && <p className="text-muted">No landlords have been added yet.</p>}
      <div className="landlord-grid">
        {landlords.data?.map((landlord) => (
          <Card key={landlord.id}>
            <CardHeader><CardTitle>{landlord.name}</CardTitle></CardHeader>
            <CardContent>
              <p><a href={`mailto:${landlord.email}`}>{landlord.email}</a></p>
              <p className="postal-address">{landlord.postalAddress}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}

export function AddLandlordPage({ accessToken, onCreated }: { accessToken: string; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const createLandlord = useCreateLandlord(accessToken);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    createLandlord.mutate({ name, email, postalAddress }, { onSuccess: onCreated });
  }

  return (
    <section className="page-content">
      <h1>Add landlord</h1>
      <Card>
        <CardHeader><CardTitle>Landlord details</CardTitle></CardHeader>
        <CardContent>
          <form className="landlord-form" onSubmit={submit}>
            <label htmlFor="landlord-name">Name
              <input id="landlord-name" required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label htmlFor="landlord-email">Email
              <input id="landlord-email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label htmlFor="landlord-address">Postal address
              <textarea id="landlord-address" required maxLength={2000} rows={4} value={postalAddress} onChange={(event) => setPostalAddress(event.target.value)} />
            </label>
            {createLandlord.isError && <p role="alert" className="text-error">Unable to add landlord. Check the details and try again.</p>}
            <Button type="submit" disabled={createLandlord.isPending}>
              {createLandlord.isPending ? "Adding..." : "Add landlord"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
