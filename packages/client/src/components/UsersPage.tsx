import { useState, type FormEvent } from "react";
import type { UserListEntry } from "@utility-bill/shared";
import { useCreateUser, useUpdatePostalAddress, useUsers } from "../hooks/useUsers";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

export function UsersPage({ accessToken }: { accessToken: string }) {
  const users = useUsers(accessToken);

  return (
    <div className="page-content">
      <h1>Users</h1>
      {users.isLoading && <p role="status">Loading users...</p>}
      {users.isError && <p role="alert" className="text-error">Unable to load users. Please try again.</p>}
      {users.data && (
        <div className="users-grid">
          {users.data.map((user) => (
            <UserCard key={user.isSelf ? "self" : user.id} user={user} accessToken={accessToken} />
          ))}
        </div>
      )}
      <CreateUserForm accessToken={accessToken} />
    </div>
  );
}

function UserCard({ user, accessToken }: { user: UserListEntry; accessToken: string }) {
  const [address, setAddress] = useState(user.postalAddress ?? "");
  const update = useUpdatePostalAddress(accessToken);

  function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update.mutate({ postalAddress: address });
  }

  return (
    <Card>
      <CardHeader><CardTitle>{user.name}{user.isSelf ? " (you)" : ""}</CardTitle></CardHeader>
      <CardContent>
        <p>{user.email ?? "No email provided by Authentik"}</p>
        {user.isSelf ? (
          <form className="user-form" onSubmit={saveAddress}>
            <label htmlFor="own-address">Postal address</label>
            <textarea id="own-address" value={address} onChange={(event) => {
              setAddress(event.target.value);
              if (update.isSuccess || update.isError) update.reset();
            }} required maxLength={2000} rows={3} disabled={update.isPending} />
            {update.isError && <p role="alert" className="text-error">Unable to save your postal address. Please try again.</p>}
            {update.isSuccess && <p role="status">Postal address saved.</p>}
            <Button type="submit" disabled={update.isPending}>{update.isPending ? "Saving..." : "Save address"}</Button>
          </form>
        ) : <p className="postal-address">{user.postalAddress}</p>}
      </CardContent>
    </Card>
  );
}

function CreateUserForm({ accessToken }: { accessToken: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const create = useCreateUser(accessToken);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    create.mutate({ name, email, postalAddress }, {
      onSuccess: () => {
        setName("");
        setEmail("");
        setPostalAddress("");
      }
    });
  }

  return (
    <Card className="add-user-card">
      <CardHeader><CardTitle>Add user</CardTitle></CardHeader>
      <CardContent>
        <p className="text-muted">Added users are private to you and cannot sign in.</p>
        <form className="user-form" onSubmit={submit}>
          <label htmlFor="user-name">Name</label>
          <input id="user-name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} disabled={create.isPending} />
          <label htmlFor="user-email">Email</label>
          <input id="user-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} disabled={create.isPending} />
          <label htmlFor="user-address">Postal address</label>
          <textarea id="user-address" value={postalAddress} onChange={(event) => setPostalAddress(event.target.value)} required maxLength={2000} rows={3} disabled={create.isPending} />
          {create.isError && <p role="alert" className="text-error">Unable to add user. Check the details and try again.</p>}
          <Button type="submit" disabled={create.isPending}>{create.isPending ? "Adding..." : "Add user"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
