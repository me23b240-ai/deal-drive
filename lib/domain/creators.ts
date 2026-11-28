export const CREATOR_STATUSES = ["to_dm", "dm_sent", "replied", "confirmed", "declined"] as const;
export type CreatorStatus = (typeof CREATOR_STATUSES)[number];

export const CREATOR_LABELS: Record<CreatorStatus, string> = {
  to_dm: "To DM",
  dm_sent: "DM sent",
  replied: "Replied",
  confirmed: "Confirmed",
  declined: "Declined",
};

const NEXT: Record<CreatorStatus, CreatorStatus[]> = {
  to_dm: ["dm_sent"],
  dm_sent: ["replied", "declined"],
  replied: ["confirmed", "declined"],
  confirmed: [],
  declined: [],
};

export const canMoveCreator = (from: CreatorStatus, to: CreatorStatus): boolean => NEXT[from].includes(to);
export const nextCreatorStatuses = (from: CreatorStatus): CreatorStatus[] => NEXT[from];

/** Accepts @name, a bare name or an instagram.com link. Returns null when it isn't a valid handle. */
export function normaliseHandle(raw: string): string | null {
  const h = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@/, "")
    .toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(h) ? h : null;
}

/** Opens the DM window in the coordinator's own browser. Nothing is sent or scraped. */
export const dmUrl = (handle: string): string => `https://ig.me/m/${handle}`;

export const CREATOR_CSV_HEADERS = ["Handle", "Name", "Niche", "Followers", "City", "Rate", "Notes"] as const;

export type CreatorInput = {
  handle: string;
  name: string | null;
  niche: string | null;
  followers: number | null;
  city: string | null;
  rateInr: number | null;
  notes: string | null;
};

/** "12.5k", "1.2M" and "12,000" all become whole numbers. Anything else is null. */
export function parseFollowers(raw: string): number | null {
  const t = raw.replace(/[,\s]/g, "").replace(/^(?:inr|rs\.?|\u20B9)/i, "");
  const m = /^(\d+(?:\.\d+)?)([kKmM])?$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] ? (m[2].toLowerCase() === "k" ? 1_000 : 1_000_000) : 1);
  return Number.isFinite(n) ? Math.round(n) : null;
}
export const parseRate = parseFollowers;

/** The first problem with a creator row, or null when it is fine. */
export function validateCreator(i: CreatorInput): string | null {
  if (normaliseHandle(i.handle) === null) return "Enter a valid Instagram handle (letters, numbers, dots and underscores).";
  if (i.followers !== null && (!Number.isInteger(i.followers) || i.followers < 0 || i.followers > 2_000_000_000)) return "Followers must be a whole number.";
  if (i.rateInr !== null && (!Number.isInteger(i.rateInr) || i.rateInr < 0 || i.rateInr > 100_000_000)) return "The rate must be a whole number of rupees.";
  for (const v of [i.name, i.niche, i.city]) if (v && v.length > 100) return "Keep names, niches and cities under 100 characters.";
  if (i.notes && i.notes.length > 1000) return "Keep notes under 1000 characters.";
  return null;
}

export const DM_MAX_WORDS = 70;

/** The only facts the DM generator may use. They come from the roster row alone; the rate is never included. */
export function creatorFacts(c: { handle: string; name: string | null; niche: string | null; followers: number | null; city: string | null }): { id: string; fact: string }[] {
  const facts = [`Instagram handle: @${c.handle}`];
  if (c.name) facts.push(`Name: ${c.name}`);
  if (c.niche) facts.push(`Niche: ${c.niche}`);
  if (c.followers !== null) facts.push(`Followers: ${c.followers}`);
  if (c.city) facts.push(`City: ${c.city}`);
  return facts.map((fact, i) => ({ id: `f${i + 1}`, fact }));
}

/** Safe DM used for the fallback. No numbers and no promises. */
export function genericDm(p: { name: string | null; eventName: string; senderName: string; niche: string | null }): string {
  const hello = p.name ? `Hi ${p.name}` : "Hi there";
  const about = p.niche ? `your ${p.niche} content` : "your content";
  return `${hello}, I'm ${p.senderName} from ${p.eventName}. We like ${about} and would love to talk about a paid creator collaboration at the festival, such as a reel or an on-ground shoot. Would you be open to a quick chat?`;
}