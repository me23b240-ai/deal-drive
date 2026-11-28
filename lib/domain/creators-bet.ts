import type { Decision } from "./decisions";

/** Bundles need a confirmed creator roster by this date (Slide 2 dependency for Bet 3). */
export const CREATORS_DEADLINE = "2026-12-04";

/** Reads the confirmed count from a flat object keyed by status, or one nested under counts or byStatus. */
export function confirmedOf(counts: unknown): number {
  if (!counts || typeof counts !== "object") return 0;
  const c = counts as Record<string, unknown>;
  const pick = (o: unknown): number | null => {
    if (o && typeof o === "object") {
      const v = (o as Record<string, unknown>).confirmed;
      if (typeof v === "number" && Number.isFinite(v)) return v;
    }
    return null;
  };
  return pick(c) ?? pick(c.counts) ?? pick(c.byStatus) ?? 0;
}

export function creatorsNote(confirmed: number): string {
  return confirmed > 0 ? `Creators confirmed: ${confirmed}.` : "Creators confirmed: 0 (bundles need a confirmed roster).";
}

/** Medium decision when no creator is confirmed on or after the deadline. */
export function creatorDecision(confirmed: number, today: string): Decision | null {
  if (confirmed > 0 || today < CREATORS_DEADLINE) return null;
  return {
    id: "creators-needed",
    severity: "medium",
    title: "Bet 3 needs confirmed creators",
    evidence: "No creator is confirmed with a rate yet. UGC and creator bundles (Bet 3) cannot be priced or sold without a confirmed roster.",
    action: "Ask coordinators to confirm creators and record their rates, starting with the ones who already replied.",
    tasksToCreate: [],
  };
}