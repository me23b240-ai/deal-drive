import { getServiceClient } from "@/lib/db/client";
import { assertWritable, requireMember } from "@/lib/db/guards";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/db/errors";
import { INTRO_LABELS, INTRO_TYPES, validateAsk, yieldByType, type IntroType, type YieldRow } from "@/lib/domain/intros";
import { normaliseCompanyName } from "@/lib/import/rows";
import type { Ctx } from "@/lib/types";
import { addCompany } from "./crm-import";
import { fetchAll } from "./page";

export type IntroRow = {
  id: string;
  askedOfType: IntroType;
  askedOfName: string;
  targetBrand: string;
  brandId: string | null;
  askedOn: string;
  given: boolean;
  givenOn: string | null;
  note: string | null;
};

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

export async function getIntros(ctx: Ctx): Promise<{ rows: IntroRow[]; yield: YieldRow[]; error: string | null }> {
  const me = requireMember(ctx);
  const { data, error } = await getServiceClient()
    .from("intros")
    .select("id, asked_of_type, asked_of_name, target_brand, brand_id, asked_on, given, given_on, note")
    .eq("event_id", ctx.eventId)
    .eq("owner_id", me)
    .order("asked_on", { ascending: false });
  if (error) return { rows: [], yield: [], error: `The intro log couldn't be loaded: ${error.message}` };
  const rows: IntroRow[] = (data ?? []).map((r) => ({
    id: String(r.id),
    askedOfType: (INTRO_TYPES as readonly string[]).includes(String(r.asked_of_type)) ? (String(r.asked_of_type) as IntroType) : "alumni",
    askedOfName: String(r.asked_of_name),
    targetBrand: String(r.target_brand),
    brandId: str(r.brand_id),
    askedOn: String(r.asked_on),
    given: r.given === true,
    givenOn: str(r.given_on),
    note: str(r.note),
  }));
  return { rows, yield: yieldByType(rows.map((r) => ({ askedOfType: r.askedOfType, given: r.given, hasCompany: r.brandId !== null }))), error: null };
}

async function myIntro(ctx: Ctx, id: string) {
  const me = requireMember(ctx);
  const { data, error } = await getServiceClient().from("intros").select("id, event_id, owner_id, asked_of_type, asked_of_name, target_brand, brand_id, given").eq("id", id).maybeSingle();
  if (error) throw new Error(`intros: ${error.message}`);
  if (!data || data.event_id !== ctx.eventId) throw new NotFoundError("Intro not found.");
  if (data.owner_id !== me) throw new ForbiddenError("This intro belongs to another coordinator.");
  return data;
}

/** The activity row is best effort: the intro itself is the record. */
async function logActivity(ctx: Ctx, brandId: string | null, type: "intro_ask" | "intro_given", summary: string): Promise<void> {
  if (!brandId) return;
  await getServiceClient().from("activities").insert({ event_id: ctx.eventId, brand_id: brandId, owner_id: ctx.memberId, event_type: type, summary, occurred_at: new Date().toISOString() });
}

export async function logAsk(ctx: Ctx, input: { askedOfType: IntroType; askedOfName: string; targetBrand: string; note?: string | null }): Promise<void> {
  assertWritable(ctx);
  const me = requireMember(ctx);
  const problem = validateAsk(input);
  if (problem) throw new ValidationError(problem);
  const key = normaliseCompanyName(input.targetBrand);
  const mine = await fetchAll<Record<string, unknown>>("brands", "id, name", { event_id: ctx.eventId, owner_id: me });
  const brandId = key ? String(mine.find((b) => normaliseCompanyName(String(b.name)) === key)?.id ?? "") || null : null;
  const { error } = await getServiceClient().from("intros").insert({
    event_id: ctx.eventId,
    owner_id: me,
    asked_of_type: input.askedOfType,
    asked_of_name: input.askedOfName.trim(),
    target_brand: input.targetBrand.trim(),
    brand_id: brandId,
    asked_on: ctx.todayIst,
    note: input.note?.trim() || null,
  });
  if (error) throw new Error(`intros: ${error.message}`);
  await logActivity(ctx, brandId, "intro_ask", `Asked ${input.askedOfName.trim()} (${INTRO_LABELS[input.askedOfType]}) for an intro.`);
}

export async function markGiven(ctx: Ctx, id: string): Promise<void> {
  assertWritable(ctx);
  const intro = await myIntro(ctx, id);
  if (intro.given) throw new ValidationError("This intro is already marked as given.");
  const { error } = await getServiceClient().from("intros").update({ given: true, given_on: ctx.todayIst }).eq("id", id);
  if (error) throw new Error(`intros: ${error.message}`);
  await logActivity(ctx, intro.brand_id ? String(intro.brand_id) : null, "intro_given", `${String(intro.asked_of_name)} made the intro.`);
}

/** Turns a given intro into a company in To Contact. A duplicate is blocked with the owner named. */
export async function startFromIntro(ctx: Ctx, id: string): Promise<{ brandId: string }> {
  assertWritable(ctx);
  const intro = await myIntro(ctx, id);
  if (!intro.given) throw new ValidationError("Mark the intro as given first.");
  if (intro.brand_id) throw new ValidationError("This intro already has a company.");
  const created = await addCompany(ctx, {
    company: String(intro.target_brand),
    contactName: null,
    role: null,
    email: null,
    phone: null,
    linkedinUrl: null,
    sector: null,
    channel: null,
    tier: null,
    approxAmountInr: null,
    status: "to_contact",
    notes: `Intro via ${String(intro.asked_of_name)} (${INTRO_LABELS[intro.asked_of_type as IntroType] ?? "contact"}).`,
  });
  const { error } = await getServiceClient().from("intros").update({ brand_id: created.id }).eq("id", id);
  if (error) throw new Error(`intros: ${error.message}`);
  return { brandId: created.id };
}