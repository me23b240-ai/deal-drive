import { randomUUID } from "node:crypto";
import { getServiceClient } from "@/lib/db/client";
import { assertWritable, requireMember } from "@/lib/db/guards";
import { ValidationError } from "@/lib/db/errors";
import { channelToInitiative, type ChannelCode } from "@/lib/domain/channels";
import { checkRow, guessFromLinkedinUrl, normaliseCompanyName, previewFromMatrix, MAX_IMPORT_ROWS, type CheckState, type ExistingIndex, type ImportRowInput, type PreviewResult } from "@/lib/import/rows";
import { readTable } from "@/lib/import/read-file";
import type { Ctx } from "@/lib/types";
import { fetchAll } from "./page";
import { listTeam } from "./team";

export async function companyIndex(ctx: Ctx): Promise<ExistingIndex> {
  const [brands, team] = await Promise.all([
    fetchAll<Record<string, unknown>>("brands", "name, owner_id", { event_id: ctx.eventId }),
    listTeam(ctx.eventId),
  ]);
  const nameOf = new Map(team.map((m) => [m.id, m.name]));
  const index: ExistingIndex = new Map();
  for (const b of brands) {
    const key = normaliseCompanyName(String(b.name ?? ""));
    if (!key || index.has(key)) continue;
    const owner = typeof b.owner_id === "string" ? b.owner_id : null;
    index.set(key, { ownerId: owner, ownerName: owner ? nameOf.get(owner) ?? "another coordinator" : "nobody yet" });
  }
  return index;
}

export async function previewImport(
  ctx: Ctx,
  file: { name: string; buffer: Buffer },
  defaults: { channel: ChannelCode | null; sector: string | null },
): Promise<PreviewResult & { filename: string }> {
  const me = requireMember(ctx);
  let matrix: string[][];
  try {
    matrix = await readTable(file.buffer, file.name);
  } catch (error) {
    throw new ValidationError(error instanceof Error && error.message.startsWith("Upload") ? error.message : "That file couldn't be read. Check it is a valid .csv or .xlsx.");
  }
  const res = previewFromMatrix(matrix, defaults, await companyIndex(ctx), me);
  if (!res.ok) throw new ValidationError(res.error);
  return { ...res.result, filename: file.name };
}

async function insertCompanies(ctx: Ctx, me: string, rows: ImportRowInput[]): Promise<string[]> {
  const supabase = getServiceClient();
  const camps = await fetchAll<Record<string, unknown>>("campaigns", "id, source_id", { event_id: ctx.eventId, kind: "initiative" });
  const initiativeOf = new Map(camps.map((c) => [String(c.source_id), String(c.id)]));
  const now = new Date().toISOString();
  const ids: string[] = [];
  const brandRows: Record<string, unknown>[] = [];
  const contactRows: Record<string, unknown>[] = [];

  for (const r of rows) {
    const id = randomUUID();
    ids.push(id);
    const li = guessFromLinkedinUrl(r.linkedinUrl ?? "");
    const code = r.channel ? channelToInitiative(r.channel) : null;
    brandRows.push({
      id,
      event_id: ctx.eventId,
      source_id: `app-${id}`,
      name: r.company,
      industry: r.sector,
      sector: r.sector,
      owner_id: me,
      linkedin_url: li.kind === "company" ? li.url : null,
      qualification: "unreviewed",
      crm_status: r.status,
      source_channel: r.channel,
      company_tier: r.tier,
      is_club_deal: false,
      call_attempts: 0,
      approx_amount_inr: r.approxAmountInr,
      final_in_kind_inr: 0,
      notes: r.notes,
      last_status_change_at: now,
      last_touch_at: now,
      initiative_id: code ? initiativeOf.get(code) ?? null : null,
    });
    if (r.contactName || r.email) {
      contactRows.push({
        brand_id: id,
        name: r.contactName ?? (r.email ? r.email.split("@")[0] : "Contact"),
        job_title: r.role,
        email: r.email,
        phone: r.phone,
        linkedin_url: li.kind === "person" ? li.url : null,
      });
    }
  }

  for (let i = 0; i < brandRows.length; i += 100) {
    const { error } = await supabase.from("brands").insert(brandRows.slice(i, i + 100));
    if (error) throw new Error(`brands: ${error.message}`);
  }
  for (let i = 0; i < contactRows.length; i += 100) {
    const { error } = await supabase.from("contacts").insert(contactRows.slice(i, i + 100));
    if (error) throw new Error(`contacts: ${error.message}`);
  }
  return ids;
}

/** The rows come from the browser, so every one is checked again against the live data before anything is saved. */
export async function commitImport(ctx: Ctx, input: { filename: string; rows: ImportRowInput[] }): Promise<{ imported: number; skipped: number; batchId: string | null }> {
  assertWritable(ctx);
  const me = requireMember(ctx);
  if (input.rows.length === 0) throw new ValidationError("Nothing selected to import.");
  if (input.rows.length > MAX_IMPORT_ROWS) throw new ValidationError(`Import at most ${MAX_IMPORT_ROWS} companies at a time.`);
  const state: CheckState = { existing: await companyIndex(ctx), seen: new Map(), meId: me };
  const checked = input.rows.map((r, i) => checkRow(r, i + 1, state));
  const ok = checked.filter((c) => !c.issues.some((i) => i.level === "error"));
  const skipped = checked.filter((c) => c.issues.some((i) => i.level === "error"));
  if (ok.length > 0) await insertCompanies(ctx, me, ok.map((c) => c.input));

  const { data, error } = await getServiceClient()
    .from("import_batches")
    .insert({
      event_id: ctx.eventId,
      owner_id: me,
      filename: input.filename.slice(0, 200),
      rows_total: input.rows.length,
      rows_imported: ok.length,
      rows_skipped: skipped.length,
      notes: { skipped: skipped.map((s) => ({ company: s.input.company, reason: s.issues.find((i) => i.level === "error")?.text ?? "" })) },
    })
    .select("id")
    .single();
  if (error) throw new Error(`import_batches: ${error.message}`);
  return { imported: ok.length, skipped: skipped.length, batchId: String(data.id) };
}

/** Add one company (manual form or the LinkedIn helper). Blocks duplicates and ownership conflicts. */
export async function addCompany(ctx: Ctx, input: ImportRowInput): Promise<{ id: string }> {
  assertWritable(ctx);
  const me = requireMember(ctx);
  const checked = checkRow(input, 1, { existing: await companyIndex(ctx), seen: new Map(), meId: me });
  const problem = checked.issues.find((i) => i.level === "error");
  if (problem) throw new ValidationError(problem.text);
  const ids = await insertCompanies(ctx, me, [checked.input]);
  const id = ids[0];
  if (!id) throw new Error("The company could not be saved.");
  return { id };
}