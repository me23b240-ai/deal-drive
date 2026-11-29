import { describe, expect, it } from "vitest";
import { CLEAR_BY_EVENT, EXPECTED, RESET_EVENT, RESET_STEPS, confirmOk, isMissingError, numbersMatch, resetEnabled } from "@/lib/seed/reset-plan";

describe("demo reset plan", () => {
  it("runs four steps in order and only targets the Saarang event", () => {
    expect([...RESET_STEPS]).toEqual(["clear", "seed", "peers", "verify"]);
    expect(RESET_EVENT).toBe("saarang-2027");
    expect([...CLEAR_BY_EVENT]).not.toContain("brands");
    expect([...CLEAR_BY_EVENT]).toContain("peer_fests");
  });
  it("accepts the seeded plan numbers and flags any difference", () => {
    expect(EXPECTED).toEqual({ floor: 742_500, baseCash: 1_490_063, stretchCash: 2_499_094, stretchSigned: 3_507_500 });
    expect(numbersMatch(EXPECTED)).toEqual({ ok: true, diffs: [] });
    const bad = numbersMatch({ ...EXPECTED, stretchCash: 2_833_078 });
    expect(bad.ok).toBe(false);
    expect(bad.diffs).toHaveLength(1);
    expect(bad.diffs[0]).toContain("stretch cash");
  });
  it("needs the exact word RESET", () => {
    expect(confirmOk("RESET")).toBe(true);
    for (const t of ["reset", " RESET", "RESET ", "", "RESE"]) expect(confirmOk(t)).toBe(false);
  });
  it("is only enabled by ALLOW_DEMO_RESET=true", () => {
    expect(resetEnabled({ ALLOW_DEMO_RESET: "true" })).toBe(true);
    for (const v of [undefined, "", "false", "TRUE", "1", "yes"]) expect(resetEnabled({ ALLOW_DEMO_RESET: v })).toBe(false);
  });
  it("treats a missing table or column as skippable", () => {
    expect(isMissingError({ code: "42P01", message: "x" })).toBe(true);
    expect(isMissingError({ code: "PGRST205", message: "x" })).toBe(true);
    expect(isMissingError({ message: "column intros.event_id does not exist" })).toBe(true);
    expect(isMissingError({ code: "23503", message: "violates foreign key constraint" })).toBe(false);
  });
});