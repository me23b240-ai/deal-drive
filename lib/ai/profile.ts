import { generateJson } from "./gemini";

export type Profile = { name: string | null; role: string | null; company: string | null };

const SYSTEM = `You extract a person's details from text they pasted from a professional profile headline.
Return JSON only: {"name": string|null, "role": string|null, "company": string|null}.
Use ONLY words that appear in the pasted text. If a value is not clearly present, use null. Never guess.`;

const clean = (v: unknown, source: string): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t.length > 120) return null;
  return source.toLowerCase().includes(t.toLowerCase()) ? t : null; // reject anything not literally in the pasted text
};

export async function extractProfile(text: string): Promise<Profile> {
  const { text: out } = await generateJson(SYSTEM, text.slice(0, 1000));
  let obj: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(out.replace(/```json|```/g, "").trim());
    if (parsed && typeof parsed === "object") obj = parsed as Record<string, unknown>;
  } catch {
    obj = {};
  }
  return { name: clean(obj.name, text), role: clean(obj.role, text), company: clean(obj.company, text) };
}