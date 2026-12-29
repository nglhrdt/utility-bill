import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Asset, SaveUtilityBill, UtilityBill } from "@utility-bill/shared";

function billQuery(accessToken: string, assetId: number | null) {
  return {
    queryKey: ["utility-bills", accessToken, assetId],
    enabled: assetId !== null,
    queryFn: async () => {
      const response = await fetch(`/api/utility-bills/${assetId}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!response.ok) throw new Error("Unable to load bills");
      return response.json() as Promise<UtilityBill[]>;
    }
  };
}

export function useUtilityBills(accessToken: string, assetId: number | null) {
  return useQuery(billQuery(accessToken, assetId));
}

export function useBillsForAssets(accessToken: string, assets: Asset[] | undefined) {
  return useQueries({
    queries: (assets ?? []).map((asset) => billQuery(accessToken, asset.id))
  });
}

export function useSaveUtilityBill(accessToken: string, assetId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ year, bill, editing }: { year: number; bill: SaveUtilityBill; editing: boolean }) => {
      const response = await fetch(`/api/utility-bills/${assetId}/${year}`, {
        method: editing ? "PUT" : "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(bill)
      });
      if (!response.ok) {
        if (response.status === 409) throw new Error("A bill already exists for this year.");
        throw new Error("Unable to save the bill. Check your entries and try again.");
      }
      return response.json() as Promise<UtilityBill>;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["utility-bills", accessToken, assetId] })
  });
}
