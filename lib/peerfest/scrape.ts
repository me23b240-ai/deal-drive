import { lookup } from "node:dns/promises";
import type { Part } from "@google/genai";
import { copilotClient, copilotFallbackModel, copilotModel } from "@/lib/ai/copilot-client";
import { ValidationError } from "@/lib/db/errors";
import { allowedByRobots, appearsIn, isPrivateIp, outlineFromHtml, outlineFromText, parseSponsorJson, type Candidate, type Outline } from "@/lib/peerfest/outline";

const UA = "DealDriveBot/1.0 (sponsor research for a college fest; respects robots.txt)";
const MAX_BYTES = 1_500_000;

export type Found = { name: string; tier: string | null; year: number | null; verified: boolean };
export type ScrapeResult = {
  source: "page" | "text" | "image";
  finalUrl: string | null;
  needsRender: boolean;
  message: string | null;
  candidates: Found[];
  dropped: number;
};

async function assertPublic(u: URL): Promise<void> {
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new ValidationError("Only http and https links are allowed.");
  if (u.port && u.port !== "80" && u.port !== "443") throw new ValidationError("That port is not allowed.");
  const addrs = await lookup(u.hostname, { all: true }).catch(() => []);
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) throw new ValidationError("That address is not a public website.");
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

async function getPage(url: string, accept: string): Promise<{ status: number; text: string; finalUrl: URL }> {
  let current: URL;
  try {
    current = new URL(url);
  } catch {
    throw new ValidationError("That is not a valid link. Include https://");
  }
  for (let hop = 0; hop < 4; hop += 1) {
    await assertPublic(current);
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { "User-Agent": UA, Accept: accept } });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      current = new URL(next, current);
      continue;
    }
    return { status: res.status, text: await readLimited(res), finalUrl: current };
  }
  throw new ValidationError("The link redirects too many times.");
}

const SYSTEM =
  'You read sponsor and partner pages of college fests in India. Return JSON only: {"sponsors":[{"name":string,"tier":string|null,"year":number|null}]}. ' +
  "Include only companies or brands that sponsor or partner with the fest. Exclude navigation items, social media handles, addresses, phone numbers, " +
  "the fest itself, its college or clubs, and section titles. tier is the nearest section title such as Title Sponsor or Powered By, otherwise null. " +
  "Keep each name as written, with normal capitalisation. Never add a name that is not in the input. Set year only if the page states the edition year.";

async function askModel(parts: Part[]): Promise<Candidate[]> {
  const ai = copilotClient();
  const models = [copilotModel(), copilotFallbackModel()].filter((m): m is string => Boolean(m));
  let last = new Error("The AI model did not answer.");
  for (const model of models) {
    try {
      const res = await Promise.race([
        ai.models.generateContent({ model, contents: [{ role: "user", parts }], config: { systemInstruction: SYSTEM, temperature: 0, responseMimeType: "application/json" } }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("The AI model took too long.")), 40_000)),
      ]);
      return parseSponsorJson(res.text ?? "");
    } catch (e) {
      last = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw last;
}

async function fromOutline(outline: Outline, festName: string, source: "page" | "text", finalUrl: string | null): Promise<ScrapeResult> {
  if (outline.lines.length === 0) return { source, finalUrl, needsRender: false, message: "No readable text was found.", candidates: [], dropped: 0 };
  const parts: Part[] = [{ text: `Fest: ${festName || "unknown"}\nPage text, one item per line. Lines starting with "# " are section headings.\n\n${outline.text}` }];
  const raw = await askModel(parts);
  const kept = raw.filter((c) => appearsIn(c.name, outline.text));
  return {
    source,
    finalUrl,
    needsRender: false,
    message: kept.length === 0 ? "No sponsor names were found in that text." : null,
    candidates: kept.map((c) => ({ ...c, verified: true })),
    dropped: raw.length - kept.length,
  };
}

export async function scrapeUrl(rawUrl: string, festName: string): Promise<ScrapeResult> {
  const first = await getPage(rawUrl, "text/html,application/xhtml+xml");
  const robots = await getPage(new URL("/robots.txt", first.finalUrl).toString(), "text/plain").catch(() => null);
  if (robots && robots.status === 200 && !allowedByRobots(robots.text, first.finalUrl.pathname || "/")) {
    throw new ValidationError("This site's robots.txt asks automated tools not to read that page. Open it yourself and paste the text or a screenshot instead.");
  }
  if (first.status !== 200) throw new ValidationError(`The page answered with status ${first.status}.`);
  const outline = outlineFromHtml(first.text);
  if (outline.looksRendered) {
    return {
      source: "page",
      finalUrl: first.finalUrl.toString(),
      needsRender: true,
      message: "This page builds its sponsor list with JavaScript, so there is nothing to read from outside. Open it in your browser, press Ctrl+A then Ctrl+C and paste the text below, or upload a screenshot of the sponsors.",
      candidates: [],
      dropped: 0,
    };
  }
  return fromOutline(outline, festName, "page", first.finalUrl.toString());
}

export function readText(text: string, festName: string): Promise<ScrapeResult> {
  return fromOutline(outlineFromText(text), festName, "text", null);
}

export async function readImage(base64: string, mimeType: string, festName: string): Promise<ScrapeResult> {
  const raw = await askModel([{ inlineData: { mimeType, data: base64 } }, { text: `Fest: ${festName || "unknown"}. This is a screenshot of its sponsors page. List the sponsor and partner names you can read.` }]);
  return {
    source: "image",
    finalUrl: null,
    needsRender: false,
    message: raw.length === 0 ? "No sponsor names could be read from that image." : "Read from a screenshot. Check each spelling before adding.",
    candidates: raw.map((c) => ({ ...c, verified: false })),
    dropped: 0,
  };
}