import { useQuery } from "@tanstack/react-query";
import type { AuthenticatedUser } from "@utility-bill/shared";

export function useAuthenticatedUser(accessToken: string | undefined) {
  return useQuery<AuthenticatedUser>({
    queryKey: ["authenticated-user", accessToken],
    enabled: Boolean(accessToken),
    retry: false,
    queryFn: async () => {
      const response = await fetch("/api/me", {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!response.ok) {
        throw new Error("Unable to load authenticated user");
      }
      return response.json() as Promise<AuthenticatedUser>;
    }
  });
}
