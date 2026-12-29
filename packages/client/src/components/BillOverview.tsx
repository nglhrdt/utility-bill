import type { MouseEvent } from "react";
import { useAssets } from "../hooks/useAssets";
import { useBillsForAssets, useUtilityBills } from "../hooks/useUtilityBills";
import { BillDocuments } from "./BillDocuments";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

type Navigate = (event: MouseEvent<HTMLAnchorElement>, destination: string) => void;

const euros = (cents: number) => new Intl.NumberFormat("en", { style: "currency", currency: "EUR" }).format(cents / 100);

export function BillOverview({ accessToken, navigate }: { accessToken: string; navigate: Navigate }) {
  const assets = useAssets(accessToken);
  const billQueries = useBillsForAssets(accessToken, assets.data);
  const loading = assets.isLoading || billQueries.some((query) => query.isLoading);
  const error = assets.isError || billQueries.some((query) => query.isError);
  const entries = (assets.data ?? []).flatMap((asset, index) =>
    (billQueries[index]?.data ?? []).map((bill) => ({ asset, bill }))
  ).sort((a, b) => b.bill.year - a.bill.year || a.asset.id - b.asset.id);

  return <div className="page-content flex flex-col gap-5">
    <h1>Utility bills</h1>
    {loading && <p role="status">Loading utility bills...</p>}
    {error && <p role="alert">Unable to load all utility bills. Please try again.</p>}
    {!loading && !error && entries.length === 0 && <p>No utility bills have been added yet.</p>}
    <div className="assets-grid">
      {entries.map(({ asset, bill }) => {
        const href = `/utility-bills/${bill.assetId}/${bill.year}`;
        return <Card key={`${bill.assetId}-${bill.year}`}>
          <CardHeader><CardTitle>Utility bill {bill.year}</CardTitle></CardHeader>
          <CardContent>
            <p className="postal-address">{asset.postalAddress}</p>
            <p>Total costs: {euros(bill.totalCents)}</p>
            <p>Balance: {euros(bill.balanceCents)}</p>
            <a href={href} onClick={(event) => navigate(event, href)}>View bill {bill.year} for {asset.postalAddress}</a>
          </CardContent>
        </Card>;
      })}
    </div>
  </div>;
}

export function BillDetail({ accessToken, assetId, year, navigate }: {
  accessToken: string; assetId: number; year: number; navigate: Navigate;
}) {
  const assets = useAssets(accessToken);
  const asset = assets.data?.find((item) => item.id === assetId);
  const bills = useUtilityBills(accessToken, asset?.id ?? null);
  const bill = bills.data?.find((item) => item.year === year);
  const loading = assets.isLoading || (!!asset && bills.isLoading);
  const error = assets.isError || bills.isError;

  return <div className="page-content flex flex-col gap-5">
    <a href="/" onClick={(event) => navigate(event, "/")}>Back to utility bills</a>
    {loading ? <p role="status">Loading utility bill...</p> :
      error ? <p role="alert">Unable to load utility bill. Please try again.</p> :
      !asset || !bill ? <h1>Utility bill not found</h1> :
      <>
        <h1>Utility bill {bill.year}</h1>
        <p className="postal-address">{asset.postalAddress}</p>
        <Card>
          <CardHeader><CardTitle>Costs and balance</CardTitle></CardHeader>
          <CardContent>
            <p>Allocable costs: {euros(bill.allocableCents)}</p>
            <p>Non-allocable costs: {euros(bill.nonAllocableCents)}</p>
            <p>Total costs: {euros(bill.totalCents)}</p>
            <p>Tenant fees: {euros(bill.paidCents)}</p>
            <p>Balance (allocable costs − fees): {euros(bill.balanceCents)}</p>
            <p>Positive balance: tenant owes; negative balance: tenant credit.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Positions</CardTitle></CardHeader>
          <CardContent>
            {bill.positions.length === 0 ? <p>No positions have been added.</p> :
              <ul>{bill.positions.map((position) => <li key={`${position.nonAllocable ? "non-allocable" : "allocable"}:${position.category}`}>
                {position.category}{position.nonAllocable ? " (non-allocable)" : ""}: {euros(position.amountCents)}
                {!!position.subPositions?.length && <ul>{position.subPositions.map((child) =>
                  <li key={child.category}>{child.category}: {euros(child.amountCents)}</li>
                )}</ul>}
              </li>)}</ul>}
          </CardContent>
        </Card>
        <BillDocuments key={`${asset.id}-${bill.year}`} accessToken={accessToken} assetId={asset.id} year={bill.year} />
      </>}
  </div>;
}
