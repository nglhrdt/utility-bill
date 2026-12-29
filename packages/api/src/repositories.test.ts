import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { AssetService } from "./asset-service.js";
import { AuthService } from "./auth.js";
import type { AssetRepository, DataAccess, UserRepository, UtilityBillRepository } from "./repositories.js";
import { UtilityBillService } from "./utility-bill-service.js";

const input = { positions: [{ category: "Water", amountCents: 15000 }] };
const bill = {
  assetId: 7, year: 2025, ...input,
  feeChanges: [{ year: 2025, month: 7, amountCents: 1000 }, { year: 2026, month: 1, amountCents: 2000 }]
};
const calculatedBill = { assetId: 7, year: 2025, ...input, allocableCents: 15000, nonAllocableCents: 0, totalCents: 15000, paidCents: 6000, balanceCents: 9000 };

function repositories() {
  const assets = {
    list: vi.fn<AssetRepository["list"]>().mockResolvedValue([]),
    create: vi.fn<AssetRepository["create"]>().mockResolvedValue(null),
    updateFees: vi.fn<AssetRepository["updateFees"]>().mockResolvedValue(false),
    findPostalAddress: vi.fn<AssetRepository["findPostalAddress"]>().mockResolvedValue(null)
  };
  const utilityBills = {
    assetExists: vi.fn<UtilityBillRepository["assetExists"]>().mockResolvedValue(true),
    findStatement: vi.fn<UtilityBillRepository["findStatement"]>().mockResolvedValue(null),
    list: vi.fn<UtilityBillRepository["list"]>().mockResolvedValue([bill]),
    create: vi.fn<UtilityBillRepository["create"]>().mockResolvedValue(bill),
    update: vi.fn<UtilityBillRepository["update"]>().mockResolvedValue(bill)
  };
  return { assets, utilityBills, checkHealth: vi.fn().mockResolvedValue(undefined) } satisfies DataAccess;
}

describe("repository-backed services", () => {
  it("delegates asset operations with the authenticated subject", async () => {
    const data = repositories();
    const service = new AssetService(data.assets);
    const asset = { type: "house" as const, postalAddress: "Address", landlordId: null, tenantId: 1 };
    const fees = [{ year: 2025, month: 1, amountCents: 100 }];

    expect(await service.list("alice")).toEqual([]);
    expect(await service.create("alice", asset)).toBeNull();
    expect(await service.updateFees("alice", 7, fees)).toBe(false);
    expect(data.assets.list).toHaveBeenCalledWith("alice");
    expect(data.assets.create).toHaveBeenCalledWith("alice", asset);
    expect(data.assets.updateFees).toHaveBeenCalledWith("alice", 7, fees);
  });

  it("calculates bill results and passes ownership to the repository", async () => {
    const data = repositories();
    const service = new UtilityBillService(data.utilityBills);

    expect(await service.list("alice", 7)).toEqual([calculatedBill]);
    expect(await service.create("alice", 7, 2025, input)).toEqual(calculatedBill);
    expect(await service.update("alice", 7, 2025, input)).toEqual(calculatedBill);
    expect(data.utilityBills.assetExists).toHaveBeenCalledWith("alice", 7);
    expect(data.utilityBills.list).toHaveBeenCalledWith("alice", 7);
    expect(data.utilityBills.create).toHaveBeenCalledWith("alice", 7, 2025, input);
    expect(data.utilityBills.update).toHaveBeenCalledWith("alice", 7, 2025, input);
  });

  it("distinguishes missing assets, missing bills, and conflicts", async () => {
    const data = repositories();
    const service = new UtilityBillService(data.utilityBills);
    data.utilityBills.assetExists.mockResolvedValueOnce(false);
    expect(await service.list("bob", 7)).toBeNull();
    expect(data.utilityBills.list).not.toHaveBeenCalled();

    data.utilityBills.create.mockResolvedValue(null);
    expect(await service.create("bob", 7, 2025, input)).toBe("conflict");
    data.utilityBills.assetExists.mockResolvedValueOnce(false);
    expect(await service.create("bob", 7, 2025, input)).toBe("not-found");
    data.utilityBills.update.mockResolvedValue(null);
    expect(await service.update("bob", 7, 2025, input)).toBeNull();
  });
});

it("serves authenticated requests using alternate repositories without PostgreSQL", async () => {
  const data = repositories();
  const users: UserRepository = {
    upsertUser: vi.fn().mockResolvedValue(undefined),
    list: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
    updatePostalAddress: vi.fn().mockResolvedValue(undefined)
  };
  const auth = new AuthService("https://issuer.example", "client");
  vi.spyOn(auth, "verifyBearerToken").mockResolvedValue({ sub: "alice", name: "Alice", email: null });
  const app = createApp(auth, users, data, "http://localhost:5173", {
    clientId: "client", authorizationUrl: "https://issuer.example/authorize", tokenUrl: "https://issuer.example/token"
  });

  expect((await request(app).get("/api/health")).body).toEqual({ status: "ok" });
  expect(data.checkHealth).toHaveBeenCalledOnce();
  expect((await request(app).get("/api/assets").set("Authorization", "Bearer " + "valid")).body).toEqual([]);
  expect((await request(app).get("/api/users").set("Authorization", "Bearer " + "valid")).body).toEqual([]);
  expect((await request(app).get("/api/utility-bills/7").set("Authorization", "Bearer " + "valid")).body).toEqual([calculatedBill]);
  expect(users.upsertUser).toHaveBeenCalledWith({ sub: "alice", name: "Alice", email: null });
  expect(users.list).toHaveBeenCalledWith("alice");
  expect(data.assets.list).toHaveBeenCalledWith("alice");
  expect(data.utilityBills.list).toHaveBeenCalledWith("alice", 7);
});
