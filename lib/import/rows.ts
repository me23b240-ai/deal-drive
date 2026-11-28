import { CHANNELS, CHANNEL_LABELS, type ChannelCode } from "../domain/channels";
import { parseInr } from "../domain/money";
import { STATUS_CODES, STATUS_LABELS } from "../domain/status";

export const MAX_IMPORT_ROWS = 300;
export const IMPORT_HEADERS = ["Company", "Contact Name", "Role", "Email", "Phone", "LinkedIn", "Sector", "Channel", "Tier", "Approx Amount", "Status", "Notes"] as const;

export type ImportStatus = "to_contact" | "send_mail";
export type Tier = "large" | "medium" | "small";

export type ImportRowInput = {
  company: string;
  contactName: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  sector: string | null;
  channel: ChannelCode | null;
  tier: Tier | null;
  approxAmountInr: number | null;
  status: ImportStatus;
  notes: string | null;
};

export type RowIssue = { level: "error" | "warn"; text: string };
export type PreviewRow = { rowNumber: number; input: ImportRowInput; issues: RowIssue[] };
export type PreviewResult = {
  rows: PreviewRow[];
  unrecognised: string[];
  summary: { total: number; ready: number; warnings: number; errors: number };
};
export type ExistingIndex = Map<string, { ownerId: string | null; ownerName: string }>;
export type CheckState = { existing: ExistingIndex; seen: Map<string, number>; meId: string };

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const NOISE = new Set(["pvt", "private", "ltd", "limited", "india", "group", "inc", "llp", "co", "company", "corp", "corporation", "the"]);

/** Matching key for duplicate detection: lower case, no punctuation, no Pvt / Ltd / India / Group style words. */
export function normaliseCompanyName(name: string): string {
  const cleaned = name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  return cleaned
    .split(" ")
    .filter((t) => t && !NOISE.has(t))
    .join("");
}

export type LinkedinGuess = { kind: "person" | "company" | "unknown"; name: string | null; url: string | null };

/** Reads only the text of the link. Nothing is fetched from LinkedIn. */
export function guessFromLinkedinUrl(raw: string): LinkedinGuess {
  const unknown: LinkedinGuess = { kind: "unknown", name: null, url: null };
  const text = raw.trim();
  if (!text) return unknown;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return unknown;
  }
  if (!/(^|\.)linkedin\.com$/i.test(url.hostname)) return unknown;
  const parts = url.pathname.split("/").filter(Boolean);
  const type = parts[0]?.toLowerCase();
  const slug = parts[1];
  if (!type || !slug) return unknown;
  const kind: LinkedinGuess["kind"] = type === "in" ? "person" : type === "company" || type === "school" ? "company" : "unknown";
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    decoded = slug;
  }
  const name = decoded
    .split("-")
    .filter((t) => t && !/\d/.test(t))
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase())
    .join(" ");
  return { kind, name: name || null, url: `https://www.linkedin.com/${type}/${slug}` };
}

type Field = "company" | "contactName" | "role" | "email" | "phone" | "linkedin" | "sector" | "channel" | "tier" | "amount" | "status" | "notes";

const ALIASES: Record<Field, string[]> = {
  company: ["company", "company name", "brand", "brand name", "organisation", "organization", "name of company"],
  contactName: ["contact", "contact name", "poc", "poc name", "person", "name"],
  role: ["role", "job title", "title", "designation", "poc role"],
  email: ["email", "e mail", "email id", "mail", "poc email"],
  phone: ["phone", "mobile", "phone number", "contact number", "number"],
  linkedin: ["linkedin", "linkedin url", "linkedin link", "profile"],
  sector: ["sector", "industry", "category"],
  channel: ["channel", "source", "source channel", "lead source"],
  tier: ["tier", "company tier", "size"],
  amount: ["amount", "approx amount", "approximate amount", "expected amount", "approx amount inr"],
  status: ["status", "crm status", "stage"],
  notes: ["notes", "note", "remarks", "comments"],
};

export function detectColumns(header: string[]): { cols: Partial<Record<Field, number>>; unrecognised: string[] } {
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

const channelLookup = new Map<string, ChannelCode>();
for (const c of CHANNELS) {
  channelLookup.set(norm(c), c);
  channelLookup.set(norm(CHANNEL_LABELS[c]), c);
}
const statusLookup = new Map<string, string>();
for (const s of STATUS_CODES) {
  statusLookup.set(norm(s), s);
  statusLookup.set(norm(STATUS_LABELS[s]), s);
}

export function rowFromCells(
  cells: string[],
  cols: Partial<Record<Field, number>>,
  defaults: { channel: ChannelCode | null; sector: string | null },
): { input: ImportRowInput; issues: RowIssue[] } {
  const get = (f: Field): string => {
    const i = cols[f];
    return i === undefined ? "" : (cells[i] ?? "").trim();
  };
  const issues: RowIssue[] = [];

  let status: ImportStatus = "to_contact";
  const rawStatus = get("status");
  if (rawStatus) {
    const code = statusLookup.get(norm(rawStatus));
    if (code === "to_contact" || code === "send_mail") status = code;
    else if (code) issues.push({ level: "error", text: `Status "${rawStatus}" can't be imported. Import as To Contact and set it in the CRM, because it needs an amount or reason.` });
    else issues.push({ level: "error", text: `Unknown status "${rawStatus}". Use To Contact or Send Mail, or leave it blank.` });
  }

  let channel = defaults.channel;
  const rawChannel = get("channel");
  if (rawChannel) {
    const c = channelLookup.get(norm(rawChannel));
    if (c) channel = c;
    else issues.push({ level: "warn", text: `Unknown channel "${rawChannel}", so the file default was used.` });
  }

  let tier: Tier | null = null;
  const rawTier = get("tier").toLowerCase();
  if (rawTier) {
    if (rawTier === "large" || rawTier === "medium" || rawTier === "small") tier = rawTier;
    else issues.push({ level: "warn", text: `Unknown tier "${rawTier}", so it was left blank.` });
  }

  let approxAmountInr: number | null = null;
  const rawAmount = get("amount");
  if (rawAmount) {
    approxAmountInr = parseInr(rawAmount);
    if (approxAmountInr === null) issues.push({ level: "warn", text: `Couldn't read the amount "${rawAmount}", so it was left blank.` });
  }

  let linkedinUrl: string | null = null;
  const rawLi = get("linkedin");
  if (rawLi) {
    linkedinUrl = guessFromLinkedinUrl(rawLi).url;
    if (!linkedinUrl) issues.push({ level: "warn", text: "The LinkedIn value isn't a linkedin.com link, so it was ignored." });
  }

  return {
    input: {
      company: get("company"),
      contactName: get("contactName") || null,
      role: get("role") || null,
      email: get("email") || null,
      phone: get("phone") || null,
      linkedinUrl,
      sector: get("sector") || defaults.sector,
      channel,
      tier,
      approxAmountInr,
      status,
      notes: get("notes") || null,
    },
    issues,
  };
}

/** Shared by the preview and by the real import, so the database never trusts what the browser sent. */
export function checkRow(input: ImportRowInput, rowNumber: number, state: CheckState, pre: RowIssue[] = []): PreviewRow {
  const issues = [...pre];
  const company = input.company.trim().replace(/\s+/g, " ");
  const key = normaliseCompanyName(company);
  if (!company || !key) {
    issues.push({ level: "error", text: "Missing company name." });
  } else {
    const hit = state.existing.get(key);
    if (hit) {
      issues.push({
        level: "error",
        text: hit.ownerId === state.meId ? "Already in your list." : `Already owned by ${hit.ownerName}. Talk to them before reaching out.`,
      });
    }
    const first = state.seen.get(key);
    if (first !== undefined) issues.push({ level: "error", text: `Duplicate of row ${first} in this file.` });
    else state.seen.set(key, rowNumber);
  }
  let email: string | null = null;
  if (input.email) {
    if (EMAIL.test(input.email.trim())) email = input.email.trim().toLowerCase();
    else issues.push({ level: "warn", text: "The email looks invalid, so it will be imported without it." });
  } else {
    issues.push({ level: "warn", text: "No email address." });
  }
  return { rowNumber, input: { ...input, company, email }, issues };
}

export function previewFromMatrix(
  matrix: string[][],
  defaults: { channel: ChannelCode | null; sector: string | null },
  existing: ExistingIndex,
  meId: string,
): { ok: true; result: PreviewResult } | { ok: false; error: string } {
  const [header, ...body] = matrix;
  if (!header) return { ok: false, error: "The file is empty." };
  const { cols, unrecognised } = detectColumns(header);
  if (cols.company === undefined) return { ok: false, error: "Couldn't find a Company column. Download the template to see the expected headers." };
  const filled = body.map((cells, i) => ({ cells, rowNumber: i + 2 })).filter((r) => r.cells.some((c) => c.trim() !== ""));
  if (filled.length === 0) return { ok: false, error: "No data rows found under the header." };
  if (filled.length > MAX_IMPORT_ROWS) return { ok: false, error: `This file has ${filled.length} rows. Import at most ${MAX_IMPORT_ROWS} at a time.` };
  const state: CheckState = { existing, seen: new Map(), meId };
  const rows = filled.map((r) => {
    const { input, issues } = rowFromCells(r.cells, cols, defaults);
    return checkRow(input, r.rowNumber, state, issues);
  });
  const errors = rows.filter((r) => r.issues.some((i) => i.level === "error")).length;
  const warnings = rows.filter((r) => !r.issues.some((i) => i.level === "error") && r.issues.length > 0).length;
  return { ok: true, result: { rows, unrecognised, summary: { total: rows.length, ready: rows.length - errors - warnings, warnings, errors } } };
}

export function templateCsv(): string {
  const example = ["Acme Foods Pvt Ltd", "Ravi Kumar", "Marketing Manager", "ravi@acme.example", "", "", "FMCG", "cold_database", "medium", "300000", "", ""];
  return `${IMPORT_HEADERS.join(",")}\r\n${example.join(",")}\r\n`;
}