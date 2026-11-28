import { describe, expect, it } from "vitest";
import { validateAsk, yieldByType } from "@/lib/domain/intros";

describe("intro log", () => {
  it("accepts named asks and refuses bulk ones", () => {
    expect(validateAsk({ askedOfName: "Dr. Rao", targetBrand: "Acme" })).toBeNull();
    expect(validateAsk({ askedOfName: "all alumni", targetBrand: "Acme" })).toContain("Bulk");
    expect(validateAsk({ askedOfName: "Asha", targetBrand: "" })).toContain("brand");
  });
  it("works out yield by type", () => {
    const rows = [
      { askedOfType: "alumni" as const, given: true, hasCompany: true },
      { askedOfType: "alumni" as const, given: false, hasCompany: false },
      { askedOfType: "dean" as const, given: true, hasCompany: false },
    ];
    expect(yieldByType(rows)).toEqual([
      { type: "alumni", asks: 2, given: 1, companies: 1, yieldPct: 50 },
      { type: "dean", asks: 1, given: 1, companies: 0, yieldPct: 100 },
    ]);
  });
});