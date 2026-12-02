import { describe, expect, it } from "vitest";
import { generateSeedReceiptSamples } from "@/lib/seed/receiptsSamples";
import { parseReceipt, receiptSchema, toVaultOrder } from "@/lib/parser";

const samples = generateSeedReceiptSamples(new Date(2026, 10, 12, 12));
describe("pasted receipts", () => {
  it.each([
    [0, "Amazon India", 16999, "2026-11-10", "402-8471920-6391842", 1],
    [1, "Flipkart", 28018, "2026-11-11", "OD332847192048192000", 1],
    [2, "Blinkit", 496, "2026-11-12", "BLK-58291042", 3],
    [3, "Croma", 21490, "2026-11-09", "CR-INV-7719402", 1],
    [4, "Netflix", 649, "2026-11-12", "NF-884120938", 1],
  ] as const)("reads sample %i (%s)", (index, store, total, orderDate, orderNo, count) => {
    const { draft } = parseReceipt(samples[index].text);
    const order = toVaultOrder(draft, "test");
    expect(order).toMatchObject({store, total, orderDate, orderNo, source:"paste"});
    expect(order.items).toHaveLength(count);
    expect(order).not.toHaveProperty("invoiceText");
  });
  it("converts line totals to unit prices and preserves model names", () => {
    expect(parseReceipt(samples[2].text).draft.items[0]).toMatchObject({ qty:"2",unitPrice:"74" });
    expect(parseReceipt(samples[1].text).draft.items[0]).toMatchObject({ name:"Nothing Phone (2a) Plus",variant:"256GB, Grey" });
  });
  it("derives warranty, return and renewal dates from confirmed fields", () => {
    const { draft } = parseReceipt(samples[3].text);
    expect(toVaultOrder(draft, "croma")).toMatchObject({returnDeadline:"2026-11-16",warranty:{months:24,serial:"LG27Q-99201481B",expiresOn:"2028-11-09"}});
    expect(toVaultOrder({...draft,orderDate:"2024-02-29",months:"12"}, "edited").warranty?.expiresOn).toBe("2025-02-28");
    expect(toVaultOrder(parseReceipt(samples[4].text).draft, "netflix").recurring?.cadence).toBe("monthly");
  });
  it.each(["12 Nov 2026","12/11/2026","November 12, 2026"])("reads Ordered on %s", date => {
    expect(parseReceipt("Ordered on "+date).draft.orderDate).toBe("2026-11-12");
  });
  it.each([["Instamart","Swiggy Instamart"],["Zepto","Zepto"],["Myntra","Myntra"],["Spotify","Spotify"]])("recognizes %s", (name,store) => {
    expect(parseReceipt(name).draft.store).toBe(store);
  });
  it("extracts inline variants, IMEI and explicit return overrides", () => {
    const {draft} = parseReceipt("Myntra\nOrder No. MN-123\n1x Phone 128 GB Black Size: M - Rs. 999\nIMEI: 123456789012345\n12 months warranty\nReturn within 4 days");
    expect(draft).toMatchObject({orderNo:"MN-123",returnDays:"4",months:"12",serial:"123456789012345"});
    expect(draft.items[0]).toMatchObject({name:"Phone",variant:"128 GB, Black, Size: M"});
  });
  it("keeps missing fields and invalid dates available for correction", () => {
    const {draft,flags} = parseReceipt("Unknown merchant\nDate: 31/02/2026\n1x Shirt");
    expect(draft.orderDate).toBe("");
    expect(draft.total).toBe("");
    expect(flags).toEqual(expect.arrayContaining(["store","orderDate","orderNo","total","items.0.unitPrice"]));
    expect(receiptSchema.safeParse(draft).success).toBe(false);
  });
});
