import type { PaperlessDocument, PaperlessUpload } from "@utility-bill/shared";
import { ArchiveError, type DocumentArchive } from "./document-archive.js";
import type { AssetRepository, UtilityBillRepository } from "./repositories.js";
import { renderStatementPdf } from "./statement-pdf.js";
import { calculateBill, monthlyFees } from "./utility-bill-service.js";

export interface StatementFile {
  filename: string;
  title: string;
  assetAddress: string;
  date: Date;
  content: Buffer;
}

export type StatementFailure = { failure: "not-found" } | { failure: "missing-address"; names: string[] };

export function assetTag(assetId: number, assetAddress: string): string {
  // Paperless limits tag names to 128 characters; the asset ID keeps them unique.
  return `Nebenkosten #${assetId} ${assetAddress.replace(/\s+/g, " ").trim()}`.slice(0, 128).trim();
}

export class StatementService {
  constructor(
    private readonly bills: UtilityBillRepository,
    private readonly assets: AssetRepository,
    private readonly archive?: DocumentArchive,
    private readonly now: () => Date = () => new Date()
  ) {}

  async create(subject: string, assetId: number, year: number): Promise<StatementFile | StatementFailure> {
    const data = await this.bills.findStatement(subject, assetId, year);
    if (!data) return { failure: "not-found" };
    const { landlord, tenant, assetAddress } = data;
    if (!landlord.postalAddress || !tenant.postalAddress) {
      return { failure: "missing-address", names: [landlord, tenant].filter((party) => !party.postalAddress).map((party) => party.name) };
    }
    const bill = calculateBill(data.bill);
    const date = this.now();
    const content = await renderStatementPdf({
      year,
      date,
      assetAddress,
      landlord: { name: landlord.name, postalAddress: landlord.postalAddress },
      tenant: { name: tenant.name, postalAddress: tenant.postalAddress },
      positions: bill.positions.filter((position) => !position.nonAllocable),
      monthlyFeeCents: monthlyFees(data.bill.feeChanges, year),
      allocableCents: bill.allocableCents,
      paidCents: bill.paidCents,
      balanceCents: bill.balanceCents
    });
    return {
      filename: `Nebenkostenabrechnung-${year}-${assetId}.pdf`,
      title: `Nebenkostenabrechnung ${year} – ${tenant.name}`.slice(0, 128),
      assetAddress,
      date,
      content
    };
  }

  async send(subject: string, userToken: string, assetId: number, year: number): Promise<PaperlessUpload | StatementFailure> {
    const archive = this.requireArchive();
    const file = await this.create(subject, assetId, year);
    if ("failure" in file) return file;
    return archive.upload(userToken, {
      tag: assetTag(assetId, file.assetAddress),
      title: file.title,
      filename: file.filename,
      created: file.date.toISOString().slice(0, 10),
      content: file.content
    });
  }

  async documents(subject: string, userToken: string, assetId: number): Promise<PaperlessDocument[] | null> {
    const address = await this.assets.findPostalAddress(subject, assetId);
    if (address === null) return null;
    return this.requireArchive().list(userToken, assetTag(assetId, address));
  }

  private requireArchive(): DocumentArchive {
    if (!this.archive) throw new ArchiveError("not-configured");
    return this.archive;
  }
}
