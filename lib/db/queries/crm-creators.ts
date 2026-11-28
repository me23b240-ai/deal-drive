import { getServiceClient } from "@/lib/db/client";
import { assertWritable, requireMember } from "@/lib/db/guards";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/db/errors";
import { generateDm, type DmResult } from "@/lib/ai/dm";
import { CREATOR_STATUSES, canMoveCreator, creatorFacts, validateCreator, normaliseHandle, type CreatorInput, type CreatorStatus } from "@/lib/domain/creators";
import { dmFollowUpDate } from "@/lib/domain/sequence";
import { checkCreatorRow, previewCreators, MAX_CREATOR_ROWS, type CreatorCheckState, type CreatorPreview } from "@/lib/import/creators";
import { readTable } from "@/lib/import/read-file";
import type { Ctx } from "@/lib/types";
import { getHolidays } from "./holidays";
import { num } from "./page";
import { listTeam } from "./team";

export type CreatorView = { id: string; handle: string; name: string | null; niche: string | null; followers: number | null; city: string | null; status: CreatorStatus; rateInr: number | null; notes: string | null };
export type CreatorCounts = { toDm: number; dmSent: number; replied: number; confirmed: number; declined: number };

const COLS = "id, handle, name, niche, followers, city, status, rate_inr, notes, owner_id";
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const asStatus = (v: unknown): CreatorStatus => ((CREATOR_STATUSES as readonly string[]).includes(String(v)) ? (String(v) as CreatorStatus) : "to_dm");

function toView(r: Record<string, unknown>): CreatorView {
  return {
    id: String(r.id),
    handle: String(r.handle),
    name: str(r.name),
    niche: str(r.niche),
    followers: r.followers === null || r.followers === undefined ? null : num(r.followers),
    city: str(r.city),
    status: asStatus(r.status),
    rateInr: r.rate_inr === null || r.rate_inr === undefined ? null : num(r.rate_inr),
    notes: str(r.notes),
  };
}

export async function listCreators(ctx: Ctx): Promise<{ rows: CreatorView[]; counts: CreatorCounts; error: string | null }> {
  const me = requireMember(ctx);
  const { data, error } = await getServiceClient().from("creators").select(COLS).eq("event_id", ctx.eventId).eq("owner_id", me).order("created_at", { ascending: false });
  const empty: CreatorCounts = { toDm: 0, dmSent: 0, replied: 0, confirmed: 0, declined: 0 };
  if (error) return { rows: [], counts: empty, error: `The creator roster couldn't be loaded: ${error.message}` };
  const rows = (data ?? []).map(toView);
  return { rows, counts: countStatuses(rows.map((r) => r.status)), error: null };
}

const countStatuses = (statuses: CreatorStatus[]): CreatorCounts => ({
  toDm: statuses.filter((s) => s === "to_dm").length,
  dmSent: statuses.filter((s) => s === "dm_sent").length,
  replied: statuses.filter((s) => s === "replied").length,
  confirmed: statuses.filter((s) => s === "confirmed").length,
  declined: statuses.filter((s) => s === "declined").length,
});

/** Event-wide counts by status. Replies and confirmations are the numbers the bet metrics can read. */
export async function getCreatorCounts(ctx: Ctx): Promise<CreatorCounts> {
  const { data } = await getServiceClient().from("creators").select("status").eq("event_id", ctx.eventId);
  return countStatuses((data ?? []).map((r) => asStatus(r.status)));
}

async function mine(ctx: Ctx, id: string) {
  const me = requireMember(ctx);
  const { data, error } = await getServiceClient().from("creators").select(`${COLS}, event_id`).eq("id", id).maybeSingle();
  if (error) throw new Error(`creators: ${error.message}`);
  if (!data || data.event_id !== ctx.eventId) throw new NotFoundError("Creator not found.");
  if (data.owner_id !== me) throw new ForbiddenError("This creator belongs to another coordinator.");
  return data;
}

async function existingHandles(ctx: Ctx): Promise<Map<string, string>> {
  const [{ data }, team] = await Promise.all([getServiceClient().from("creators").select("handle, owner_id").eq("event_id", ctx.eventId), listTeam(ctx.eventId)]);
  const nameOf = new Map(team.map((m) => [m.id, m.name]));
  return new Map((data ?? []).map((r) => [String(r.handle), r.owner_id ? nameOf.get(String(r.owner_id)) ?? "another coordinator" : "nobody yet"]));
}

const clean = (i: CreatorInput): CreatorInput => ({ ...i, handle: normaliseHandle(i.handle) ?? i.handle.trim(), name: i.name?.trim() || null, niche: i.niche?.trim() || null, city: i.city?.trim() || null, notes: i.notes?.trim() || null });

export async function addCreator(ctx: Ctx, raw: CreatorInput): Promise<{ id: string }> {
  assertWritable(ctx);
  const me = requireMember(ctx);
  const input = clean(raw);
  const problem = validateCreator(input);
  if (problem) throw new ValidationError(problem);
  const owner = (await existingHandles(ctx)).get(input.handle);
  if (owner !== undefined) throw new ValidationError(`@${input.handle} is already on the roster (${owner}).`);
  const { data, error } = await getServiceClient()
    .from("creators")
    .insert({ event_id: ctx.eventId, handle: input.handle, name: input.name, niche: input.niche, followers: input.followers, city: input.city, rate_inr: input.rateInr, notes: input.notes, status: "to_dm", owner_id: me })
    .select("id")
    .single();
  if (error) throw new Error(`creators: ${error.message}`);
  return { id: String(data.id) };
}

export async function updateCreator(ctx: Ctx, id: string, raw: CreatorInput): Promise<void> {
  assertWritable(ctx);
  const current = await mine(ctx, id);
  const input = clean(raw);
  const problem = validateCreator(input);
  if (problem) throw new ValidationError(problem);
  if (input.handle !== current.handle) {
    const owner = (await existingHandles(ctx)).get(input.handle);
    if (owner !== undefined) throw new ValidationError(`@${input.handle} is already on the roster (${owner}).`);
  }
  const { error } = await getServiceClient()
    .from("creators")
    .update({ handle: input.handle, name: input.name, niche: input.niche, followers: input.followers, city: input.city, rate_inr: input.rateInr, notes: input.notes })
    .eq("id", id);
  if (error) throw new Error(`creators: ${error.message}`);
}

export async function setCreatorStatus(ctx: Ctx, id: string, to: CreatorStatus): Promise<void> {
  assertWritable(ctx);
  const c = await mine(ctx, id);
  const from = asStatus(c.status);
  if (!canMoveCreator(from, to)) throw new ValidationError(`Can't move from ${from.replace("_", " ")} to ${to.replace("_", " ")}.`);
  if (to === "confirmed" && !(num(c.rate_inr) > 0)) throw new ValidationError("Add the agreed rate first. The slab builder uses it as the creator's price.");
  const { error } = await getServiceClient().from("creators").update({ status: to }).eq("id", id);
  if (error) throw new Error(`creators: ${error.message}`);
}

/** Drafts a DM from the roster row only. Nothing is sent. */
export async function generateCreatorDm(ctx: Ctx, id: string): Promise<DmResult> {
  assertWritable(ctx);
  const me = requireMember(ctx);
  const c = toView(await mine(ctx, id));
  const team = await listTeam(ctx.eventId);
  return generateDm({
    handle: c.handle,
    name: c.name,
    niche: c.niche,
    eventName: ctx.event.name,
    senderName: team.find((m) => m.id === me)?.name ?? "The sponsorship team",
    facts: creatorFacts(c),
  });
}

/** After the coordinator sent the DM themselves: status, activity (best effort) and a follow-up task in 3 business days. */
export async function logDmSent(ctx: Ctx, id: string): Promise<{ warnings: string[] }> {
  assertWritable(ctx);
  const me = requireMember(ctx);
  const c = await mine(ctx, id);
  if (asStatus(c.status) !== "to_dm") throw new ValidationError("A DM is already logged for this creator.");
  const supabase = getServiceClient();
  const { error } = await supabase.from("creators").update({ status: "dm_sent" }).eq("id", id);
  if (error) throw new Error(`creators: ${error.message}`);

  const warnings: string[] = [];
  const now = new Date().toISOString();
  const act = await supabase.from("activities").insert({ event_id: ctx.eventId, owner_id: me, event_type: "outreach_sent", outcome: "instagram", summary: `Instagram DM sent to @${String(c.handle)}`, occurred_at: now });
  if (act.error) warnings.push("The DM is logged on the roster, but the activity feed only takes company activity, so no feed entry was written.");

  const holidays = await getHolidays(ctx.eventId);
  const task = await supabase.from("tasks").insert({
    event_id: ctx.eventId,
    title: `DM follow-up: @${String(c.handle)}`,
    owner_id: me,
    created_by: me,
    due_date: dmFollowUpDate(ctx.todayIst, holidays),
    status: "todo",
    source: "sequence",
  });
  if (task.error) warnings.push(`The follow-up task couldn't be created (${task.error.message.slice(0, 80)}).`);
  return { warnings };
}

export async function previewCreatorFile(ctx: Ctx, file: { name: string; buffer: Buffer }): Promise<CreatorPreview & { filename: string }> {
  requireMember(ctx);
  let matrix: string[][];
  try {
    matrix = await readTable(file.buffer, file.name);
  } catch (error) {
    throw new ValidationError(error instanceof Error && error.message.startsWith("Upload") ? error.message : "That file couldn't be read. Check it is a valid .csv or .xlsx.");
  }
  const res = previewCreators(matrix, await existingHandles(ctx));
  if (!res.ok) throw new ValidationError(res.error);
  return { ...res.result, filename: file.name };
}

/** The rows come from the browser, so each one is checked again against the live roster. */
export async function importCreators(ctx: Ctx, rows: CreatorInput[]): Promise<{ imported: number; skipped: number }> {
  assertWritable(ctx);
  const me = requireMember(ctx);
  if (rows.length === 0) throw new ValidationError("Nothing selected to import.");
  if (rows.length > MAX_CREATOR_ROWS) throw new ValidationError(`Import at most ${MAX_CREATOR_ROWS} creators at a time.`);
  const state: CreatorCheckState = { existing: await existingHandles(ctx), seen: new Map() };
  const checked = rows.map((r, i) => checkCreatorRow(clean(r), i + 1, state));
  const ok = checked.filter((c) => !c.issues.some((i) => i.level === "error"));
  if (ok.length > 0) {
    const { error } = await getServiceClient()
      .from("creators")
      .insert(ok.map((c) => ({ event_id: ctx.eventId, handle: c.input.handle, name: c.input.name, niche: c.input.niche, followers: c.input.followers, city: c.input.city, rate_inr: c.input.rateInr, notes: c.input.notes, status: "to_dm", owner_id: me })));
    if (error) throw new Error(`creators: ${error.message}`);
  }
  return { imported: ok.length, skipped: checked.length - ok.length };
}