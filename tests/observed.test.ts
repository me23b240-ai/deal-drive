import { describe, expect, it } from "vitest";
import { OBSERVED_MIN_N, applyObserved } from "@/lib/model/observed";
import { DEFAULT_SETTINGS, projectPlan, type PlanState } from "@/lib/model/projection";

const S: PlanState = {
  signedToDate: 1_100_000, signedDealsToDate: 4, openProspectInr: 3_075_000, openProspectCount: 14,
  queueWarm: 25, queueOther: 42, observedInkindShare: 0.1,
};
const warm = (o: number, r: number, p: number, c: number) => ({ warmth: "warm", outreached: o, responded: r, prospective_or_better: p, converted: c });
const other = (o: number, r: number, p: number, c: number) => ({ warmth: "other", outreached: o, responded: r, prospective_or_better: p, converted: c });

describe("use observed rates", () => {
  it("uses 20 outreached as the threshold", () => {
    expect(OBSERVED_MIN_N).toBe(20);
    const r = applyObserved(DEFAULT_SETTINGS, [warm(20, 10, 5, 2), other(19, 5, 1, 0)]);
    expect(r.notes.map((n) => [n.segment, n.used])).toEqual([["warm", true], ["other", false]]);
    expect(r.settings.base.other).toEqual(DEFAULT_SETTINGS.base.other);
    expect(r.settings.stretch.other).toEqual(DEFAULT_SETTINGS.stretch.other);
  });
  it("replaces the base and stretch rates of a used segment only", () => {
    const r = applyObserved(DEFAULT_SETTINGS, [warm(40, 20, 10, 4), other(5, 1, 0, 0)]);
    const want = { response: 0.5, proposalRate: 0.5, signRate: 0.4 };
    expect(r.settings.base.warm).toEqual(want);
    expect(r.settings.stretch.warm).toEqual(want);
    expect(r.settings.base.closeRate).toBe(DEFAULT_SETTINGS.base.closeRate);
    expect(r.settings.stretch.inkindShare).toBe(DEFAULT_SETTINGS.stretch.inkindShare);
  });
  it("keeps the assumption for a rate with no denominator", () => {
    const r = applyObserved(DEFAULT_SETTINGS, [warm(5, 1, 0, 0), other(40, 10, 0, 0)]);
    expect(r.settings.base.other.response).toBe(0.25);
    expect(r.settings.base.other.proposalRate).toBe(0);
    expect(r.settings.base.other.signRate).toBe(DEFAULT_SETTINGS.base.other.signRate);
    expect(r.notes[1]?.reason).toContain("assumed (no proposals yet)");
  });
  it("does nothing without rows and never changes its input", () => {
    const r = applyObserved(DEFAULT_SETTINGS, []);
    expect(r.settings).toEqual(DEFAULT_SETTINGS);
    expect(r.notes.every((n) => !n.used)).toBe(true);
    applyObserved(DEFAULT_SETTINGS, [warm(40, 20, 10, 4)]);
    expect(DEFAULT_SETTINGS.base.warm.signRate).toBe(0.5);
  });
  it("changes the projection when the observed rates are worse", () => {
    const obs = applyObserved(DEFAULT_SETTINGS, [warm(50, 20, 5, 1)]).settings;
    expect(projectPlan(S, DEFAULT_SETTINGS).base.cashBeforeFest).toBe(1_490_063);
    expect(projectPlan(S, obs).base.cashBeforeFest).toBeLessThan(1_490_063);
  });
});