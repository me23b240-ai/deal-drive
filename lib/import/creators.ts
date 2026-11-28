import { CREATOR_CSV_HEADERS, normaliseHandle, parseFollowers, validateCreator, type CreatorInput } from "../domain/creators";

export const MAX_CREATOR_ROWS = 300;
export type CreatorIssue = { level: "error" | "warn"; text: string };
export type CreatorPreviewRow = { rowNumber: number; input: CreatorInput; issues: CreatorIssue[] };
export type CreatorPreview = { rows: CreatorPreviewRow[]; unrecognised: string[]; summary: { total: number; ready: number; errors: number } };
export type CreatorCheckState = { existing: Map<string, string>; seen: Map<string, number> };

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
type Field = "handle" | "name" | "niche" | "followers" | "city" | "rate" | "notes";
const ALIASES: Record<Field, string[]> = {
  handle: ["handle", "instagram", "instagram handle", "insta", "ig", "username", "ig handle"],
  name: ["name", "creator", "creator name", "full name"],
  niche: ["niche", "category", "genre", "topic"],
  followers: ["followers", "follower count", "audience", "subscribers"],
  city: ["city", "location", "based in"],
  rate: ["rate", "rate inr", "price", "fee", "ask", "rate card"],
  notes: ["notes", "note", "remarks", "comments"],
};

export function detectCreatorColumns(header: string[]): { cols: Partial<Record<Field, number>>; unrecognised: string[] } {
  const cols: Partial<Record<Field, number>> = {};
  const unrecognised: string[] = [];
  header.forEach((h, i) => {
    const key = norm(h);
    if (!key) return;
    const field = (Object.keys(ALIASES) as Field[]).find((f) => cols[f] === undefined && ALIASES[f].includes(key));
    if (field) cols[field] = i;
    else unrecognised.push(h.trim());
  });
  return { cols, unrecognised };
}

/** Shared by the preview and by the real import, so the browser is never trusted. */
export function checkCreatorRow(input: CreatorInput, rowNumber: number, state: CreatorCheckState, pre: CreatorIssue[] = []): CreatorPreviewRow {
  const issues = [...pre];
  const handle = normaliseHandle(input.handle);
  if (!handle) {
    issues.push({ level: "error", text: "Not a valid Instagram handle." });
  } else {
    const owner = state.existing.get(handle);
    if (owner !== undefined) issues.push({ level: "error", text: `@${handle} is already on the roster (${owner}).` });
    const first = state.seen.get(handle);
    if (first !== undefined) issues.push({ level: "error", text: `Duplicate of row ${first} in this file.` });
    else state.seen.set(handle, rowNumber);
    const problem = validateCreator({ ...input, handle });
    if (problem && !issues.some((i) => i.level === "error")) issues.push({ level: "error", text: problem });
  }
  return { rowNumber, input: { ...input, handle: handle ?? input.handle.trim() }, issues };
}

export function previewCreators(matrix: string[][], existing: Map<string, string>): { ok: true; result: CreatorPreview } | { ok: false; error: string } {
  const [header, ...body] = matrix;
  if (!header) return { ok: false, error: "The file is empty." };
  const { cols, unrecognised } = detectCreatorColumns(header);
  if (cols.handle === undefined) return { ok: false, error: "Couldn't find a Handle column. Download the template to see the expected headers." };
  const filled = body.map((cells, i) => ({ cells, rowNumber: i + 2 })).filter((r) => r.cells.some((c) => c.trim() !== ""));
  if (filled.length === 0) return { ok: false, error: "No data rows found under the header." };
  if (filled.length > MAX_CREATOR_ROWS) return { ok: false, error: `This file has ${filled.length} rows. Import at most ${MAX_CREATOR_ROWS} at a time.` };
  const state: CreatorCheckState = { existing, seen: new Map() };
  const rows = filled.map((r) => {
    const get = (f: Field): string => {
      const i = cols[f];
      return i === undefined ? "" : (r.cells[i] ?? "").trim();
    };
    const pre: CreatorIssue[] = [];
    const followersRaw = get("followers");
    const rateRaw = get("rate");
    const followers = followersRaw ? parseFollowers(followersRaw) : null;
    const rateInr = rateRaw ? parseFollowers(rateRaw) : null;
    if (followersRaw && followers === null) pre.push({ level: "warn", text: `Couldn't read followers "${followersRaw}", so it was left blank.` });
    if (rateRaw && rateInr === null) pre.push({ level: "warn", text: `Couldn't read the rate "${rateRaw}", so it was left blank.` });
    return checkCreatorRow({ handle: get("handle"), name: get("name") || null, niche: get("niche") || null, followers, city: get("city") || null, rateInr, notes: get("notes") || null }, r.rowNumber, state, pre);
  });
  const errors = rows.filter((r) => r.issues.some((i) => i.level === "error")).length;
  return { ok: true, result: { rows, unrecognised, summary: { total: rows.length, ready: rows.length - errors, errors } } };
}

export function creatorTemplateCsv(): string {
  return `${CREATOR_CSV_HEADERS.join(",")}\r\n@example_creator,Example Creator,Food,12.5k,Chennai,15000,Open to reels\r\n`;
}