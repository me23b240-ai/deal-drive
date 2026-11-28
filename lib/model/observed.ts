import type { ModelSettings, ScenarioSettings } from "./projection";

/** A segment needs at least this many outreached companies before its observed rates replace the assumption. */
export const OBSERVED_MIN_N = 20;

export type WarmthLite = { warmth: string; outreached: number; responded: number; prospective_or_better: number; converted: number };
export type SegmentNote = { segment: "warm" | "other"; used: boolean; outreached: number; reason: string };
type Rates = { response: number; proposalRate: number; signRate: number };

const pct = (x: number): string => `${Math.round(x * 1000) / 10}%`;

function withSeg(sc: ScenarioSettings, seg: "warm" | "other", r: Rates): ScenarioSettings {
  return seg === "warm" ? { ...sc, warm: r } : { ...sc, other: r };
}

/**
 * Replaces the assumed response, proposal and sign rates of a segment by the observed ones (base and stretch),
 * only when the segment has at least minN outreached. A rate with no denominator keeps its assumption.
 */
export function applyObserved(
  settings: ModelSettings,
  warmth: WarmthLite[],
  minN: number = OBSERVED_MIN_N,
): { settings: ModelSettings; notes: SegmentNote[] } {
  let out = settings;
  const notes: SegmentNote[] = [];
  for (const seg of ["warm", "other"] as const) {
    const w = warmth.find((r) => r.warmth === seg);
    const o = w?.outreached ?? 0;
    if (!w || o < minN) {
      notes.push({ segment: seg, used: false, outreached: o, reason: `${o} outreached, under ${minN}: the assumed rates stay` });
      continue;
    }
    const response = w.responded / o;
    const proposal = w.responded > 0 ? w.prospective_or_better / w.responded : null;
    const sign = w.prospective_or_better > 0 ? w.converted / w.prospective_or_better : null;
    const rates = (a: Rates): Rates => ({ response, proposalRate: proposal ?? a.proposalRate, signRate: sign ?? a.signRate });
    out = { ...out, base: withSeg(out.base, seg, rates(out.base[seg])), stretch: withSeg(out.stretch, seg, rates(out.stretch[seg])) };
    notes.push({
      segment: seg,
      used: true,
      outreached: o,
      reason: `${o} outreached: response ${pct(response)}, proposal ${proposal === null ? "assumed (no responses yet)" : pct(proposal)}, sign ${sign === null ? "assumed (no proposals yet)" : pct(sign)}`,
    });
  }
  return { settings: out, notes };
}