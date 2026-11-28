import { describe, expect, it } from "vitest";
import { detectColumns, guessFromLinkedinUrl, normaliseCompanyName, previewFromMatrix, type ExistingIndex } from "@/lib/import/rows";

describe("company name matching", () => {
  it("ignores legal suffixes, punctuation and case", () => {
    expect(normaliseCompanyName("Acme Foods Pvt. Ltd.")).toBe(normaliseCompanyName("ACME FOODS"));
    expect(normaliseCompanyName("The Coca-Cola Company India")).toBe("cocacola");
    expect(normaliseCompanyName("Tata & Sons Group")).toBe("tataandsons");
  });
});

describe("linkedin guess", () => {
  it("reads a person's name from the slug and drops id tokens", () => {
    const g = guessFromLinkedinUrl("https://www.linkedin.com/in/ravi-kumar-1a2b3c4d/?utm=x");
    expect(g.kind).toBe("person");
    expect(g.name).toBe("Ravi Kumar");
    expect(g.url).toBe("https://www.linkedin.com/in/ravi-kumar-1a2b3c4d");
  });
  it("reads a company page", () => {
    const g = guessFromLinkedinUrl("linkedin.com/company/acme-foods");
    expect(g.kind).toBe("company");
    expect(g.name).toBe("Acme Foods");
  });
  it("rejects other sites", () => {
    expect(guessFromLinkedinUrl("https://example.com/in/someone").kind).toBe("unknown");
  });
});

describe("file preview", () => {
  const existing: ExistingIndex = new Map([
    ["mine", { ownerId: "me", ownerName: "Me" }],
    ["theirs", { ownerId: "x", ownerName: "Asha" }],
  ]);
  const header = ["company name", "POC", "E-mail", "Channel", "Status", "Mystery"];
  const run = (rows: string[][]) => previewFromMatrix([header, ...rows], { channel: "cold_database", sector: null }, existing, "me");

  it("detects headers case-insensitively and lists unknown ones", () => {
    const { cols, unrecognised } = detectColumns(header);
    expect(cols.company).toBe(0);
    expect(cols.email).toBe(2);
    expect(unrecognised).toEqual(["Mystery"]);
  });
  it("flags duplicates with the owner and never guesses an unknown status", () => {
    const r = run([
      ["Mine Pvt Ltd", "A", "a@x.com", "", "", ""],
      ["Theirs Ltd", "B", "b@x.com", "", "", ""],
      ["Fresh Co", "C", "", "", "weird", ""],
      ["Good One", "D", "d@x.com", "other_fest", "", ""],
    ]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const rows = r.result.rows;
    expect(rows[0]?.issues[0]?.text).toBe("Already in your list.");
    expect(rows[1]?.issues[0]?.text).toContain("Asha");
    expect(rows[2]?.issues.some((i) => i.text.includes("Unknown status"))).toBe(true);
    expect(rows[3]?.issues).toEqual([]);
    expect(rows[3]?.input.channel).toBe("other_fest");
    expect(r.result.summary).toEqual({ total: 4, ready: 1, warnings: 0, errors: 3 });
  });
  it("catches a duplicate inside the same file and a missing company column", () => {
    const r = run([["Repeat", "", "a@x.com", "", "", ""], ["repeat pvt ltd", "", "a@x.com", "", "", ""]]);
    expect(r.ok && r.result.rows[1]?.issues.some((i) => i.text.includes("Duplicate of row 2"))).toBe(true);
    expect(previewFromMatrix([["foo", "bar"], ["1", "2"]], { channel: null, sector: null }, existing, "me").ok).toBe(false);
  });
});