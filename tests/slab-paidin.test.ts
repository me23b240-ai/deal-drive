import { describe, expect, it } from "vitest";
import { evaluateSlab, type SlabInput, type SlabItem } from "@/lib/domain/slab";

const item = (over: Partial<SlabItem> = {}): SlabItem => ({ name: "Banner", qty: 1, unitPriceInr: 100_000, paidIn: "cash", costOffsetCategory: null, isCustom: false, priceMinInr: 80_000, soldElsewhere: false, ...over });
const slab = (items: SlabItem[], over: Partial<SlabInput> = {}): SlabInput => ({
  items, discountInr: 0, terms: "100_0", today: "2026-12-01", sector: null, competing: [],
  settings: { exclusiveSectors: [], earlyBirdDeadline: null, earlyBirdPct: null }, ...over,
});

describe("paid in", () => {
  it("shows cash, in-kind and cost avoided as three separate numbers", () => {
    const r = evaluateSlab(slab([item({ unitPriceInr: 900_000, priceMinInr: null }), item({ name: "Goodies", paidIn: "kind_goodies", isCustom: true, priceMinInr: null, unitPriceInr: 20_000 }), item({ name: "Hotel rooms", paidIn: "kind_cost_offset", costOffsetCategory: "hotel", isCustom: true, priceMinInr: null, unitPriceInr: 30_000 })]));
    expect(r.totalInr).toBe(950_000);
    expect(r.cashInr).toBe(900_000);
    expect(r.inKindInr).toBe(20_000);
    expect(r.costAvoidedInr).toBe(30_000);
    expect(r.preFestCashInr).toBe(900_000);
  });
  it("needs a category on a cost-offset line, and sends it for head approval", () => {
    const bad = evaluateSlab(slab([item(), item({ name: "Flights", paidIn: "kind_cost_offset", isCustom: true, priceMinInr: null, unitPriceInr: 1_000 })]));
    expect(bad.blocked.some((b) => b.includes("cost category"))).toBe(true);
    const ok = evaluateSlab(slab([item({ unitPriceInr: 1_000_000 }), item({ name: "Flights", paidIn: "kind_cost_offset", costOffsetCategory: "flights", isCustom: true, priceMinInr: null, unitPriceInr: 1_000 })]));
    expect(ok.blocked).toEqual([]);
    expect(ok.flags.map((f) => f.code)).toContain("cost_offset");
    expect(ok.termsStatus).toBe("pending_approval");
  });
  it("counts goodies and cost offsets together against the 5% cap", () => {
    const r = evaluateSlab(slab([item({ unitPriceInr: 100_000 }), item({ name: "Prizes", paidIn: "kind_cost_offset", costOffsetCategory: "prizes", isCustom: true, priceMinInr: null, unitPriceInr: 6_000 })]));
    expect(r.flags.map((f) => f.code)).toContain("in_kind_cap");
  });
});