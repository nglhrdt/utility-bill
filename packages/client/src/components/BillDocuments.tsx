import { useAssetDocuments, useDownloadStatement, useSendStatement } from "../hooks/useStatements";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

export function BillDocuments({ accessToken, assetId, year }: { accessToken: string; assetId: number; year: number }) {
  const download = useDownloadStatement(accessToken, assetId, year);
  const send = useSendStatement(accessToken, assetId, year);
  const documents = useAssetDocuments(accessToken, assetId);

  return <Card>
    <CardHeader><CardTitle>Statement and documents</CardTitle></CardHeader>
    <CardContent className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" disabled={download.isPending} onClick={() => download.mutate()}>
          {download.isPending ? "Creating PDF..." : "Download PDF"}
        </Button>
        <Button type="button" variant="outline" disabled={send.isPending} onClick={() => send.mutate()}>
          {send.isPending ? "Sending..." : "Send PDF to Paperless"}
        </Button>
      </div>
      {download.isError && <p role="alert">{download.error.message}</p>}
      {send.isError && <p role="alert">{send.error.message}</p>}
      {send.isSuccess && <p role="status">Sent to Paperless. Refresh the list once Paperless has processed it.</p>}
      <h2>Paperless documents for this asset</h2>
      {documents.isLoading ? <p role="status">Loading documents...</p> :
        documents.isError ? <p role="alert">{documents.error.message}</p> :
        documents.data?.length === 0 ? <p>No documents in Paperless yet.</p> :
        <ul>{documents.data?.map((item) => <li key={item.id}>
          <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a> ({item.created.slice(0, 10)})
        </li>)}</ul>}
      <Button type="button" variant="outline" disabled={documents.isFetching} onClick={() => void documents.refetch()}>
        Refresh documents
      </Button>
    </CardContent>
  </Card>;
}
