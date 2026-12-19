import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateUser, UpdatePostalAddress, UserListEntry } from "@utility-bill/shared";

export function useUsers(accessToken: string) {
  return useQuery<UserListEntry[]>({
    queryKey: ["users", accessToken],
    queryFn: async () => {
      const response = await fetch("/api/users", {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!response.ok) throw new Error("Unable to load users");
      return response.json() as Promise<UserListEntry[]>;
    }
  });
}

export function useCreateUser(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (user: CreateUser) => {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(user)
      });
      if (!response.ok) throw new Error("Unable to create user");
      return response.json() as Promise<UserListEntry>;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["users", accessToken] })
  });
}

export function useUpdatePostalAddress(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (address: UpdatePostalAddress) => {
      const response = await fetch("/api/me/address", {
        method: "PUT",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(address)
      });
      if (!response.ok) throw new Error("Unable to update postal address");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["users", accessToken] })
  });
}
