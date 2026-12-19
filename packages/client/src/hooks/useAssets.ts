import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Asset, CreateAsset } from "@utility-bill/shared";

export function useAssets(accessToken: string) {
  return useQuery<Asset[]>({
    queryKey: ["assets", accessToken],
    queryFn: async () => {
      const response = await fetch("/api/assets", {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!response.ok) throw new Error("Unable to load assets");
      return response.json() as Promise<Asset[]>;
    }
  });
}

export function useCreateAsset(accessToken: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (asset: CreateAsset) => {
      const response = await fetch("/api/assets", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(asset)
      });
      if (!response.ok) throw new Error("Unable to create asset");
      return response.json() as Promise<Asset>;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["assets", accessToken] })
  });
}
