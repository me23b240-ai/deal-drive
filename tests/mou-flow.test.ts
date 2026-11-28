import { describe, expect, it } from "vitest";
import { legalNextStatuses } from "@/lib/domain/crm-rules";
import { dealTotals, defaultProformaDue } from "@/lib/domain/mou-flow";

describe("mou flow helpers", () => {
  it("keeps cash, in-kind goodies and cost avoided as three numbers", () => {
    const t = dealTotals([
      { category: "Package", priceInr: 600_000, paidIn: "cash" },
      { category: "Custom", priceInr: 20_000, paidIn: "kind_goodies" },
      { category: "Custom", priceInr: 30_000, paidIn: "kind_cost_offset" },
      { category: "Discount", priceInr: 50_000, paidIn: "cash" },
    ]);
    expect(t).toEqual({ count: 3, totalInr: 600_000, cashInr: 550_000, inKindInr: 20_000, costAvoidedInr: 30_000, discountInr: 50_000 });
  });
  it("puts the proforma due date a week before the fest, never before the MoU date", () => {
    expect(defaultProformaDue("2027-01-20", "2026-12-10")).toBe("2027-01-13");
    expect(defaultProformaDue("2027-01-20", "2027-01-18")).toBe("2027-01-18");
  });
  it("no longer offers Converted in the status dropdown", () => {
    expect(legalNextStatuses("prospective")).not.toContain("converted");
    expect(legalNextStatuses("prospective")).toContain("rejected");
  });
});