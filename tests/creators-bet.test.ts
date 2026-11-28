import { describe, expect, it } from "vitest";
import { confirmedOf, creatorDecision, creatorsNote } from "@/lib/domain/creators-bet";

describe("creators for bet-3", () => {
  it("reads the confirmed count from the usual shapes", () => {
    expect(confirmedOf({ confirmed: 3, replied: 1 })).toBe(3);
    expect(confirmedOf({ counts: { confirmed: 2 } })).toBe(2);
    expect(confirmedOf({ byStatus: { confirmed: 5 } })).toBe(5);
    expect(confirmedOf(null)).toBe(0);
    expect(confirmedOf({ replied: 4 })).toBe(0);
  });
  it("raises the decision only with no confirmed creators on or after 4 Dec", () => {
    expect(creatorDecision(0, "2026-12-03")).toBeNull();
    expect(creatorDecision(0, "2026-12-04")?.severity).toBe("medium");
    expect(creatorDecision(0, "2026-12-04")?.title).toBe("Bet 3 needs confirmed creators");
    expect(creatorDecision(2, "2026-12-10")).toBeNull();
  });
  it("words the card note", () => {
    expect(creatorsNote(0)).toContain("0");
    expect(creatorsNote(3)).toBe("Creators confirmed: 3.");
  });
});