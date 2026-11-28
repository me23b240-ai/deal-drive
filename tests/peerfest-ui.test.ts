import { describe, expect, it } from "vitest";
import { festTimingText, validResearchHours, validateSponsor } from "@/lib/domain/peerfest-ui";

const event = { start: "2027-01-20", end: "2027-01-22" };

describe("peer fest timing text", () => {
  it("tags a fest that ends before the event", () => {
    const t = festTimingText({ start: "2027-01-05", end: "2027-01-08" }, event);
    expect(t.tag).toBe("before");
    expect(t.days).toBe(12);
  });
  it("tags a fest after the event, an overlap and missing dates", () => {
    expect(festTimingText({ start: "2027-02-01", end: "2027-02-03" }, event)).toMatchObject({ tag: "after", days: 10 });
    expect(festTimingText({ start: "2027-01-21", end: "2027-01-24" }, event).tag).toBe("overlaps");
    expect(festTimingText({ start: null, end: null }, event).tag).toBe("unknown");
  });
});

describe("sponsor and research checks", () => {
  const base = { name: "Acme", sector: "FMCG", tier: "Title", year: 2026, sourceUrl: "https://example.com/sponsors", evidenceNote: null };
  it("needs a name and some evidence", () => {
    expect(validateSponsor(base)).toBeNull();
    expect(validateSponsor({ ...base, name: " " })).toContain("name");
    expect(validateSponsor({ ...base, sourceUrl: null, evidenceNote: null })).toContain("source");
    expect(validateSponsor({ ...base, sourceUrl: null, evidenceNote: "Seen on the banner" })).toBeNull();
    expect(validateSponsor({ ...base, sourceUrl: "ftp://x" })).toContain("http");
    expect(validateSponsor({ ...base, year: 26 })).toContain("year");
  });
  it("limits research hours", () => {
    expect(validResearchHours(2)).toBe(true);
    expect(validResearchHours(0)).toBe(false);
    expect(validResearchHours(40)).toBe(false);
  });
});