import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiError, PaperlessDocument, PaperlessUpload } from "@utility-bill/shared";

async function request(accessToken: string, url: string, fallback: string, method = "GET") {
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as ApiError | null;
    throw new Error(body?.error.message ?? fallback);
  }
  return response;
}

export function useDownloadStatement(accessToken: string, assetId: number, year: number) {
  return useMutation({
    mutationFn: async () => {
      const response = await request(accessToken, `/api/utility-bills/${assetId}/${year}/pdf`, "Unable to create the PDF.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `Nebenkostenabrechnung-${year}-${assetId}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    }
  });
}

export function useSendStatement(accessToken: string, assetId: number, year: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await request(accessToken, `/api/utility-bills/${assetId}/${year}/paperless`, "Unable to send the PDF to Paperless.", "POST");
      return response.json() as Promise<PaperlessUpload>;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["paperless-documents", accessToken, assetId] })
  });
}

export function useAssetDocuments(accessToken: string, assetId: number) {
  return useQuery({
    queryKey: ["paperless-documents", accessToken, assetId],
    // Each attempt signs in to Paperless, so failures are retried only on request.
    retry: false,
    queryFn: async () => {
      const response = await request(accessToken, `/api/assets/${assetId}/documents`, "Unable to load documents.");
      return response.json() as Promise<PaperlessDocument[]>;
    }
  });
}
