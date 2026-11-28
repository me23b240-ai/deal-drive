import { describe, expect, it } from "vitest";
import { validateOpening } from "@/lib/ai/guards";
import { canMoveCreator, creatorFacts, genericDm, normaliseHandle, parseFollowers, validateCreator } from "@/lib/domain/creators";
import { previewCreators } from "@/lib/import/creators";

describe("creator rules", () => {
  it("reads follower counts written the way people write them", () => {
    expect(parseFollowers("12.5k")).toBe(12_500);
    expect(parseFollowers("1.2M")).toBe(1_200_000);
    expect(parseFollowers("12,000")).toBe(12_000);
    expect(parseFollowers("lots")).toBeNull();
  });
  it("validates a roster row", () => {
    const ok = { handle: "@Foodie.Amy", name: "Amy", niche: "Food", followers: 12_000, city: "Chennai", rateInr: 15_000, notes: null };
    expect(validateCreator(ok)).toBeNull();
    expect(validateCreator({ ...ok, handle: "bad handle!" })).toContain("handle");
    expect(validateCreator({ ...ok, followers: -5 })).toContain("Followers");
    expect(validateCreator({ ...ok, rateInr: 1.5 })).toContain("rate");
  });
  it("moves forward only, and still normalises links", () => {
    expect(canMoveCreator("to_dm", "dm_sent")).toBe(true);
    expect(canMoveCreator("to_dm", "confirmed")).toBe(false);
    expect(canMoveCreator("replied", "confirmed")).toBe(true);
    expect(normaliseHandle("https://www.instagram.com/some.one/?hl=en")).toBe("some.one");
  });
});

describe("DM facts and guards", () => {
  const row = { handle: "foodie_amy", name: "Amy", niche: "Food", followers: 12_000, city: "Chennai" };
  it("builds facts from the roster row only, never the rate", () => {
    const facts = creatorFacts(row).map((f) => f.fact).join(" | ");
    expect(facts).toContain("Niche: Food");
    expect(facts).toContain("Followers: 12000");
    expect(facts).not.toMatch(/rate|price/i);
  });
  it("accepts numbers that are in the facts and rejects others", () => {
    const facts = creatorFacts(row);
    expect(validateOpening("Your 12000 followers love food content. Open to a chat?", ["f4"], facts).ok).toBe(true);
    expect(validateOpening("Your 99999 followers love food. Open to a chat?", [], facts).ok).toBe(false);
  });
  it("has a safe fallback with no numbers", () => {
    const dm = genericDm({ name: "Amy", eventName: "Saarang", senderName: "Asha", niche: "food" });
    expect(dm).toContain("Amy");
    expect(dm).not.toMatch(/\d/);
  });
});

describe("creator csv preview", () => {
  const existing = new Map([["taken", "Asha"]]);
  const header = ["Instagram", "Creator", "Follower count", "Fee", "Mystery"];
  it("reads rows, flags duplicates and bad handles, and lists unknown columns", () => {
    const r = previewCreators(
      [header, ["@foodie_amy", "Amy", "12.5k", "15,000", ""], ["taken", "Tom", "", "", ""], ["bad handle!", "X", "", "", ""], ["Foodie_Amy", "Again", "", "", ""]],
      existing,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [a, b, c, d] = r.result.rows;
    expect(a?.input).toMatchObject({ handle: "foodie_amy", followers: 12_500, rateInr: 15_000 });
    expect(a?.issues).toEqual([]);
    expect(b?.issues[0]?.text).toContain("Asha");
    expect(c?.issues[0]?.text).toContain("valid");
    expect(d?.issues.some((i) => i.text.includes("Duplicate of row 2"))).toBe(true);
    expect(r.result.unrecognised).toEqual(["Mystery"]);
    expect(r.result.summary).toEqual({ total: 4, ready: 1, errors: 3 });
  });
  it("needs a handle column", () => {
    expect(previewCreators([["Name"], ["Amy"]], existing).ok).toBe(false);
  });
});