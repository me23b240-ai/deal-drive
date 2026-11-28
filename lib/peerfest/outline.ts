import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";

const SKIP = "script, style, noscript, svg, nav, header, footer, form, iframe, template, button";
const HEADING = /^h[1-6]$/;

export type Outline = { lines: string[]; text: string; looksRendered: boolean };

const clean = (s: string): string => s.replace(/\s+/g, " ").trim();

/** Short visible text and image names from a sponsors page, in page order. Headings are marked with "# ". */
export function outlineFromHtml(html: string): Outline {
  const $ = cheerio.load(html);
  $(SKIP).remove();
  const lines: string[] = [];
  const push = (raw: string, heading: boolean) => {
    const t = clean(raw);
    if (t.length < 2 || t.length > 80) return;
    const line = heading ? `# ${t}` : t;
    if (lines[lines.length - 1] === line || lines[lines.length - 1] === t) return;
    lines.push(line);
  };
  const walk = (node: AnyNode) => {
    if (node.type === "text") {
      push(node.data, false);
      return;
    }
    if (node.type !== "tag") return;
    const name = node.name.toLowerCase();
    if (name === "img") {
      push($(node).attr("alt") ?? $(node).attr("title") ?? "", false);
      return;
    }
    if (HEADING.test(name)) {
      push($(node).text(), true);
      return;
    }
    for (const child of node.children) walk(child);
  };
  for (const child of $("body").get(0)?.children ?? []) walk(child);
  const capped = lines.slice(0, 400);
  const body = capped.filter((l) => !l.startsWith("# "));
  return { lines: capped, text: capped.join("\n"), looksRendered: body.length < 3 || capped.join(" ").length < 120 };
}

/** Pasted page text: every short line is kept. */
export function outlineFromText(text: string): Outline {
  const lines = text.split(/\r?\n/).map(clean).filter((l) => l.length >= 2 && l.length <= 80).slice(0, 400);
  return { lines, text: lines.join("\n"), looksRendered: false };
}

export const norm = (s: string): string => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");

export type Candidate = { name: string; tier: string | null; year: number | null };

/** Reads the model's JSON. Anything malformed is dropped rather than guessed. */
export function parseSponsorJson(text: string): Candidate[] {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return [];
  }
  const list = Array.isArray(data) ? data : data && typeof data === "object" ? (data as { sponsors?: unknown }).sponsors : null;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const r = item as { name?: unknown; tier?: unknown; year?: unknown };
    const name = typeof r.name === "string" ? clean(r.name) : "";
    if (name.length < 2 || name.length > 80 || seen.has(norm(name))) continue;
    seen.add(norm(name));
    const tier = typeof r.tier === "string" && clean(r.tier) ? clean(r.tier).slice(0, 60) : null;
    const year = typeof r.year === "number" && r.year >= 2015 && r.year <= 2030 ? r.year : null;
    out.push({ name, tier, year });
  }
  return out;
}

/** A name from page text must appear in that text. This blocks invented sponsors. */
export function appearsIn(name: string, outlineText: string): boolean {
  const n = norm(name);
  return n.length >= 2 && norm(outlineText).includes(n);
}

export function isPrivateIp(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v.includes(":")) return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
  const p = v.split(".").map(Number);
  if (p.length !== 4 || p.some((x) => !Number.isInteger(x))) return true;
  const [a, b] = p as [number, number, number, number];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Minimal robots.txt check for the "*" group. Longest matching rule wins; ties allow. */
export function allowedByRobots(txt: string, path: string): boolean {
  let applies = false;
  let lastWasAgent = false;
  const rules: { allow: boolean; p: string }[] = [];
  for (const raw of txt.split(/\r?\n/)) {
    const line = (raw.split("#")[0] ?? "").trim();
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const val = line.slice(i + 1).trim();
    if (key === "user-agent") {
      if (!lastWasAgent) applies = false;
      if (val === "*") applies = true;
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (applies && (key === "disallow" || key === "allow") && val) rules.push({ allow: key === "allow", p: val.replace(/\$$/, "").replace(/\*.*$/, "") });
  }
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    if (!r.p || !path.startsWith(r.p)) continue;
    if (!best || r.p.length > best.len || (r.p.length === best.len && r.allow)) best = { allow: r.allow, len: r.p.length };
  }
  return best ? best.allow : true;
}