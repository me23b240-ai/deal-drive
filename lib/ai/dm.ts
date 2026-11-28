import { genericDm, DM_MAX_WORDS } from "../domain/creators";
import { GeminiUnavailable, generateJson } from "./gemini";
import { validateOpening, wordCount, type SuppliedFact } from "./guards";

export type DmInput = { handle: string; name: string | null; niche: string | null; eventName: string; senderName: string; facts: SuppliedFact[] };
export type DmResult = { dm: string; factsUsed: string[]; warning: string | null; usedAi: boolean; model: string | null };

const SYSTEM = `You write ONLY a short Instagram direct message from a college-festival sponsorship team to a creator.
Rules:
- One paragraph, at most ${DM_MAX_WORDS} words. Friendly and natural, like a person, not a brand blast.
- Invite them to talk about a paid creator collaboration at the festival, with one concrete deliverable idea such as a reel, a story takeover or an on-ground shoot.
- Use ONLY the numbered facts supplied about the creator. Do not invent anything about them.
- Do not use any number unless it appears in the supplied facts. Do not mention prices or promise any amount.
- No links, no hashtags, no emoji.
- End with a short question.
Return JSON only: {"dm": string, "facts_used": string[]} where facts_used lists the ids of the facts you used.`;

function parse(text: string): { dm: unknown; facts_used: unknown } | null {
  try {
    const obj: unknown = JSON.parse(text.replace(/```json|```/g, "").trim());
    return obj && typeof obj === "object" ? (obj as { dm: unknown; facts_used: unknown }) : null;
  } catch {
    return null;
  }
}

export async function generateDm(input: DmInput): Promise<DmResult> {
  const fallback = (warning: string): DmResult => ({
    dm: genericDm({ name: input.name, eventName: input.eventName, senderName: input.senderName, niche: input.niche }),
    factsUsed: [],
    warning,
    usedAi: false,
    model: null,
  });
  const prompt = [
    `Event: ${input.eventName}`,
    `Sender: ${input.senderName}`,
    `Facts about the creator:\n${input.facts.map((f) => `- [${f.id}] ${f.fact}`).join("\n")}`,
  ].join("\n");
  let reason = "The model output was not usable.";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { text, model } = await generateJson(SYSTEM, prompt);
      const obj = parse(text);
      if (!obj) {
        reason = "The model did not return valid JSON.";
        continue;
      }
      const checked = validateOpening(obj.dm, obj.facts_used, input.facts, `${input.eventName} ${input.senderName} ${input.handle}`);
      if (!checked.ok) {
        reason = checked.reason;
        continue;
      }
      if (wordCount(checked.opening) > DM_MAX_WORDS) {
        reason = `The DM was longer than ${DM_MAX_WORDS} words.`;
        continue;
      }
      return { dm: checked.opening, factsUsed: checked.factsUsed, warning: null, usedAi: true, model };
    } catch (error) {
      const message = error instanceof GeminiUnavailable ? error.message : "The AI request failed.";
      return fallback(`${message} A generic DM was used instead. You can edit it.`);
    }
  }
  return fallback(`${reason} A generic DM was used instead. You can edit it.`);
}