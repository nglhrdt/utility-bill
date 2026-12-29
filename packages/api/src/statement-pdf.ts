import { createRequire } from "node:module";
import PDFDocument from "pdfkit";

export interface Statement {
  year: number;
  date: Date;
  assetAddress: string;
  landlord: { name: string; postalAddress: string };
  tenant: { name: string; postalAddress: string };
  positions: { category: string; amountCents: number; subPositions?: { category: string; amountCents: number }[] }[];
  monthlyFeeCents: number[];
  allocableCents: number;
  paidCents: number;
  balanceCents: number;
}

const require = createRequire(import.meta.url);
const regular = require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf");
const bold = require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf");

const months = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const euros = (cents: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100);
const germanDate = (date: Date) => new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "Europe/Berlin" }).format(date);

export function renderStatementPdf(statement: Statement): Promise<Buffer> {
  const { landlord, tenant, year, balanceCents } = statement;
  const doc = new PDFDocument({ size: "A4", margin: 56, info: { Title: `Nebenkostenabrechnung ${year}`, Author: landlord.name } });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const amountWidth = 110;

  const text = (value: string, font = regular, align: "left" | "right" = "left") => {
    doc.font(font).text(value, left, doc.y, { width, align });
  };
  const row = (label: string, cents: number, { font = regular, indent = 0 } = {}) => {
    doc.font(font);
    const labelOptions = { width: width - amountWidth - indent };
    if (doc.y + doc.heightOfString(label, labelOptions) > doc.page.height - doc.page.margins.bottom) doc.addPage();
    const top = doc.y;
    doc.text(euros(cents), left + width - amountWidth, top, { width: amountWidth, align: "right" });
    doc.text(label, left + indent, top, labelOptions);
  };
  const rule = () => {
    doc.moveDown(0.3);
    doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(0.5).stroke();
    doc.moveDown(0.3);
  };
  const heading = (value: string) => {
    // Keeps a heading together with at least its first rows.
    if (doc.y > doc.page.height - doc.page.margins.bottom - 70) doc.addPage();
    doc.moveDown();
    text(value, bold);
    rule();
  };

  doc.fontSize(9);
  text(`${landlord.name}\n${landlord.postalAddress}`, regular, "right");
  doc.moveDown(2).fontSize(11);
  text(`${tenant.name}\n${tenant.postalAddress}`);
  doc.moveDown(2);
  text(germanDate(statement.date), regular, "right");
  doc.moveDown().fontSize(14);
  text(`Nebenkostenabrechnung ${year}`, bold);
  doc.moveDown(0.5).fontSize(10);
  text(`Objekt: ${statement.assetAddress.replace(/\s*\n\s*/g, ", ")}`);
  text(`Abrechnungszeitraum: 01.01.${year} – 31.12.${year}`);
  doc.moveDown();
  text(`Guten Tag ${tenant.name},\n\nnachfolgend erhalten Sie die Abrechnung der umlagefähigen Nebenkosten.`);

  heading("Umlagefähige Kosten");
  if (statement.positions.length === 0) text("Keine umlagefähigen Kosten.");
  for (const position of statement.positions) {
    row(position.category, position.amountCents);
    for (const child of position.subPositions ?? []) row(`davon ${child.category}`, child.amountCents, { indent: 16 });
  }
  rule();
  row("Summe umlagefähige Kosten", statement.allocableCents, { font: bold });

  heading("Geleistete Vorauszahlungen");
  statement.monthlyFeeCents.forEach((cents, index) => row(`${months[index]} ${year}`, cents));
  rule();
  row("Summe Vorauszahlungen", statement.paidCents, { font: bold });

  heading("Saldo");
  row("Umlagefähige Kosten", statement.allocableCents);
  row("abzüglich Vorauszahlungen", -statement.paidCents);
  rule();
  const balanceLabel = balanceCents > 0 ? "Nachzahlung" : balanceCents < 0 ? "Guthaben" : "Ausgeglichen";
  row(balanceLabel, Math.abs(balanceCents), { font: bold });
  doc.moveDown(2);
  text(`Mit freundlichen Grüßen\n\n\n${landlord.name}`);

  doc.end();
  return result;
}
