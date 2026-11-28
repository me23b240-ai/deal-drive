export const INTRO_TYPES = ["alumni", "acr_office", "dean", "director", "signed_sponsor", "creator"] as const;
export type IntroType = (typeof INTRO_TYPES)[number];

export const INTRO_LABELS: Record<IntroType, string> = {
  alumni: "Alumni",
  acr_office: "ACR office",
  dean: "Dean",
  director: "Director",
  signed_sponsor: "Signed sponsor",
  creator: "Creator",
};

const BULK = /\b(all|every|everyone|everybody|mailing list|bulk|group|batch)\b/i;

/** Named asks only: one person, one target brand. Anything that reads like a mass ask is refused. */
export function validateAsk(i: { askedOfName: string; targetBrand: string }): string | null {
  const who = i.askedOfName.trim();
  const brand = i.targetBrand.trim();
  if (who.length < 2) return "Name the person you are asking.";
  if (BULK.test(who)) return "Name one person. Bulk asks aren't logged here.";
  if (brand.length < 2) return "Enter the brand you want an intro to.";
  if (who.length > 200 || brand.length > 200) return "That is too long.";
  return null;
}

export type IntroLite = { askedOfType: IntroType; given: boolean; hasCompany: boolean };
export type YieldRow = { type: IntroType; asks: number; given: number; companies: number; yieldPct: number | null };

export function yieldByType(rows: IntroLite[]): YieldRow[] {
  return INTRO_TYPES.map((type) => {
    const mine = rows.filter((r) => r.askedOfType === type);
    const given = mine.filter((r) => r.given).length;
    return { type, asks: mine.length, given, companies: mine.filter((r) => r.hasCompany).length, yieldPct: mine.length ? Math.round((given / mine.length) * 100) : null };
  }).filter((r) => r.asks > 0);
}