export const PEER_COMPLIANCE_NOTE =
  "Use public pages only. Respect each site's terms and robots.txt, look at company-level information first, never collect personal data from behind a login, and honour any opt-out.";

export type FestTiming = { tag: "before" | "after" | "overlaps" | "unknown"; days: number | null; text: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ms = (d: string): number => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
export const daysBetween = (a: string, b: string): number => Math.round((ms(b) - ms(a)) / 86_400_000);

/** Where a peer fest sits in time relative to the event. */
export function festTimingText(fest: { start: string | null; end: string | null }, event: { start: string | null; end: string | null }, eventName = "Saarang"): FestTiming {
  const ok = [fest.start, fest.end, event.start, event.end].every((d) => d !== null && DAY.test(d));
  if (!ok) return { tag: "unknown", days: null, text: "Dates not set" };
  const [fs, fe, es, ee] = [fest.start, fest.end, event.start, event.end] as [string, string, string, string];
  if (fe < es) {
    const n = daysBetween(fe, es);
    return { tag: "before", days: n, text: `Before ${eventName} (ends ${n} day${n === 1 ? "" : "s"} earlier)` };
  }
  if (fs > ee) {
    const n = daysBetween(ee, fs);
    return { tag: "after", days: n, text: `After ${eventName} (starts ${n} day${n === 1 ? "" : "s"} later)` };
  }
  return { tag: "overlaps", days: 0, text: `Overlaps ${eventName}` };
}

export type SponsorInput = { name: string; sector: string | null; tier: string | null; year: number | null; sourceUrl: string | null; evidenceNote: string | null };

/** A sponsor needs a name and some evidence of where it was found. Returns the first problem, or null. */
export function validateSponsor(i: SponsorInput): string | null {
  if (!i.name.trim()) return "Enter the sponsor's name.";
  if (i.name.length > 200) return "The name is too long.";
  if (i.year !== null && (!Number.isInteger(i.year) || i.year < 2000 || i.year > 2100)) return "Enter a four-digit year.";
  if (i.sourceUrl && !/^https?:\/\/\S+$/i.test(i.sourceUrl.trim())) return "The source must be a web link starting with http:// or https://.";
  if (!i.sourceUrl?.trim() && !i.evidenceNote?.trim()) return "Add the source link or a note on where you found it.";
  return null;
}

export const validResearchHours = (h: number): boolean => Number.isFinite(h) && h >= 0.25 && h <= 12;