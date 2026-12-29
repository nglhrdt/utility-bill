import request from "supertest";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { AuthService } from "./auth.js";
import { ArchiveError, type DocumentArchive } from "./document-archive.js";
import type { DataAccess, StatementData, UserRepository } from "./repositories.js";
import { assetTag } from "./statement-service.js";

const data: StatementData = {
  assetAddress: "Hauptstraße 1\n10115 Berlin",
  landlord: { name: "Łukasz Vermieter", postalAddress: "Vermietweg 2" },
  tenant: { name: "Maria Mieterin", postalAddress: "Mietgasse 3" },
  bill: {
    assetId: 7, year: 2025,
    positions: [
      { category: "Wasser", amountCents: 50000, subPositions: [{ category: "Kaltwasser", amountCents: 20000 }] },
      { category: "Reparatur", amountCents: 99900, nonAllocable: true }
    ],
    feeChanges: [{ year: 2025, month: 7, amountCents: 1000 }]
  }
};

function setup({ statement = data as StatementData | null, configured = true } = {}) {
  const findStatement = vi.fn().mockResolvedValue(statement);
  const findPostalAddress = vi.fn(async (subject: string) => subject === "alice" ? data.assetAddress : null);
  const archive = {
    upload: vi.fn<DocumentArchive["upload"]>().mockResolvedValue({ taskId: "task-1" }),
    list: vi.fn<DocumentArchive["list"]>().mockResolvedValue([])
  };
  const auth = new AuthService("https://issuer.example", "client");
  vi.spyOn(auth, "verifyBearerToken").mockResolvedValue({ sub: "alice", name: "Alice", email: null });
  const app = createApp(
    auth,
    { upsertUser: vi.fn() } as unknown as UserRepository,
    { utilityBills: { findStatement }, assets: { findPostalAddress } } as unknown as DataAccess,
    "http://localhost:5173",
    { clientId: "client", authorizationUrl: "https://issuer.example/a", tokenUrl: "https://issuer.example/t" },
    undefined,
    configured ? archive : undefined
  );
  return { app, archive, findStatement, findPostalAddress };
}

const pdfPath = "/api/utility-bills/7/2025/pdf";
const sendPath = "/api/utility-bills/7/2025/paperless";
const documentsPath = "/api/assets/7/documents";

async function pdfText(content: Uint8Array) {
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(content)), { mergePages: true });
  return text.replace(/\s+/g, " ");
}

describe("statement API", () => {
  it("requires authentication", async () => {
    const { app, findStatement, archive } = setup();
    expect((await request(app).get(pdfPath)).status).toBe(401);
    expect((await request(app).post(sendPath)).status).toBe(401);
    expect((await request(app).get(documentsPath)).status).toBe(401);
    expect(findStatement).not.toHaveBeenCalled();
    expect(archive.list).not.toHaveBeenCalled();
  });

  it("creates a German PDF with only allocable costs, fees and the balance", async () => {
    const { app, findStatement } = setup();
    const response = await request(app).get(pdfPath).set("Authorization", "Bearer valid").buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done(null, Buffer.concat(chunks)));
    });
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toBe("application/pdf");
    expect(response.headers["content-disposition"]).toBe("attachment; filename=Nebenkostenabrechnung-2025-7.pdf");
    expect(findStatement).toHaveBeenCalledWith("alice", 7, 2025);
    const text = await pdfText(response.body);
    expect(text.indexOf("Łukasz Vermieter")).toBeLessThan(text.indexOf("Maria Mieterin"));
    for (const expected of ["Mietgasse 3", "Wasser", "davon Kaltwasser", "Januar 2025", "Summe Vorauszahlungen", "60,00 €", "Nachzahlung", "440,00 €"]) {
      expect(text).toContain(expected);
    }
    expect(text).not.toContain("Reparatur");
    expect(text).not.toContain("999,00");
  });

  it("uploads the PDF with the asset tag using the caller's token", async () => {
    const { app, archive } = setup();
    const response = await request(app).post(sendPath).set("Authorization", "Bearer user-token");
    expect(response.status).toBe(202);
    expect(response.body).toEqual({ taskId: "task-1" });
    expect(archive.upload).toHaveBeenCalledWith("user-token", expect.objectContaining({
      tag: "Nebenkosten #7 Hauptstraße 1 10115 Berlin",
      title: "Nebenkostenabrechnung 2025 – Maria Mieterin",
      filename: "Nebenkostenabrechnung-2025-7.pdf"
    }));
  });

  it("rejects unknown bills, missing addresses and invalid parameters", async () => {
    const unknown = setup({ statement: null });
    expect((await request(unknown.app).post(sendPath).set("Authorization", "Bearer t")).status).toBe(404);
    const incomplete = setup({ statement: { ...data, landlord: { name: "Alice", postalAddress: null } } });
    const response = await request(incomplete.app).get(pdfPath).set("Authorization", "Bearer t");
    expect(response.status).toBe(422);
    expect(response.body.error.message).toContain("postal address for Alice");
    expect((await request(incomplete.app).get("/api/utility-bills/x/2025/pdf").set("Authorization", "Bearer t")).status).toBe(400);
    expect((await request(incomplete.app).get("/api/assets/0/documents").set("Authorization", "Bearer t")).status).toBe(400);
    expect(incomplete.archive.upload).not.toHaveBeenCalled();
  });

  it("lists documents only for the caller's asset", async () => {
    const { app, archive, findPostalAddress } = setup();
    expect((await request(app).get(documentsPath).set("Authorization", "Bearer t")).body).toEqual([]);
    expect(archive.list).toHaveBeenCalledWith("t", assetTag(7, data.assetAddress));
    findPostalAddress.mockResolvedValueOnce(null);
    expect((await request(app).get(documentsPath).set("Authorization", "Bearer t")).status).toBe(404);
    expect(archive.list).toHaveBeenCalledTimes(1);
  });

  it("reports Paperless failures without details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { app, archive } = setup();
    archive.list.mockRejectedValueOnce(new ArchiveError("denied"));
    const denied = await request(app).get(documentsPath).set("Authorization", "Bearer t");
    expect([denied.status, denied.body.error.code]).toEqual([502, "PAPERLESS_DENIED"]);
    const unconfigured = setup({ configured: false });
    expect((await request(unconfigured.app).post(sendPath).set("Authorization", "Bearer t")).status).toBe(503);
    expect((await request(unconfigured.app).get(pdfPath).set("Authorization", "Bearer t")).status).toBe(200);
    vi.restoreAllMocks();
  });

  it("limits asset tags to Paperless's maximum length", () => {
    expect(assetTag(7, "a".repeat(300))).toHaveLength(128);
  });
});
