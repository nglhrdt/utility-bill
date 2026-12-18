import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateLandlord, Landlord } from "@utility-bill/shared";

export function useLandlords(accessToken: string) {
  return useQuery<Landlord[]>({
    queryKey: ["landlords", accessToken],
    retry: false,
    queryFn: async () => {
      const response = await fetch("/api/landlords", {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!response.ok) throw new Error("Unable to load landlords");
      return response.json() as Promise<Landlord[]>;
    }
  });
}

export function useCreateLandlord(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (landlord: CreateLandlord) => {
      const response = await fetch("/api/landlords", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(landlord)
      });
      if (!response.ok) throw new Error("Unable to add landlord");
      return response.json() as Promise<Landlord>;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["landlords"] });
    }
  });
}
