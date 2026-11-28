import { getServiceClient } from "@/lib/db/client";
import { NotFoundError, ValidationError } from "@/lib/db/errors";
import { assertWritable } from "@/lib/db/guards";
import { norm } from "@/lib/peerfest/outline";
import type { Found } from "@/lib/peerfest/scrape";
import type { Ctx } from "@/lib/types";
import { fetchAll } from "./page";

type Row = Record<string, unknown>;
const s = (v: unknown): string => (v === null || v === undefined ? "" : String(v));

export type Annotated = Found & { existsAs: "crm" | "lead" | "this_fest" | null; seenAtOtherFests: number };

async function context(ctx: Ctx) {
  const [brands, leads, fests, sponsorRows] = await Promise.all([
    fetchAll<Row>("brands", "id, name, crm_status", { event_id: ctx.eventId }),
    fetchAll<Row>("lead_candidates", "brand_name", { event_id: ctx.eventId }),
    fetchAll<Row>("peer_fests", "id, name, tier, research_status, sponsor_page_url, researcher_id", { event_id: ctx.eventId }),
    fetchAll<Row>("peer_fest_sponsors", "peer_fest_id, brand_name", {}),
  ]);
  const festIds = new Set(fests.map((f) => s(f.id)));
  return {
    fests,
    crm: new Set(brands.filter((b) => b.crm_status !== null).map((b) => norm(s(b.name)))),
    lead: new Set(leads.map((l) => norm(s(l.brand_name)))),
    sponsors: sponsorRows.filter((r) => festIds.has(s(r.peer_fest_id))).map((r) => ({ festId: s(r.peer_fest_id), key: norm(s(r.brand_name)) })),
  };
}

/** Marks each found name: already a company, already a lead, already listed for this fest, and how many other fests list it. */
export async function annotate(ctx: Ctx, festId: string | null, found: Found[]): Promise<Annotated[]> {
  const c = await context(ctx);
  return found.map((f) => {
    const key = norm(f.name);
    const existsAs = c.crm.has(key) ? "crm" : c.lead.has(key) ? "lead" : festId && c.sponsors.some((x) => x.festId === festId && x.key === key) ? "this_fest" : null;
    return { ...f, existsAs, seenAtOtherFests: new Set(c.sponsors.filter((x) => x.key === key && x.festId !== festId).map((x) => x.festId)).size };
  });
}

export type FestInput = { festId?: string | undefined; name?: string | undefined; tier?: "iit" | "iim" | "other" | undefined; city?: string | undefined; institution?: string | undefined; startsOn?: string | undefined; url?: string | undefined };
export type NewSponsor = { name: string; tier: string | null; year: number | null };
export type AddResult = { festId: string; festName: string; added: number; alreadyKnown: number; skipped: number; sponsorsNow: number };

export async function addSponsors(ctx: Ctx, input: { fest: FestInput; sourceUrl: string | null; sponsors: NewSponsor[] }): Promise<AddResult> {
  assertWritable(ctx);
  const sb = getServiceClient();
  const c = await context(ctx);

  let fest = input.fest.festId ? c.fests.find((f) => s(f.id) === input.fest.festId) : c.fests.find((f) => norm(s(f.name)) === norm(input.fest.name ?? ""));
  if (input.fest.festId && !fest) throw new NotFoundError("Fest not found.");
  if (!fest) {
    const name = (input.fest.name ?? "").trim();
    if (!name) throw new ValidationError("Give the fest a name.");
    if (!input.fest.tier) throw new ValidationError("Pick the fest type: IIT, IIM or other.");
    const { data, error } = await sb
      .from("peer_fests")
      .insert({
        event_id: ctx.eventId,
        name,
        institution: input.fest.institution?.trim() || name,
        city: input.fest.city?.trim() || "",
        tier: input.fest.tier,
        starts_on: input.fest.startsOn || null,
        sponsor_page_url: input.fest.url || input.sourceUrl,
        research_status: "researching",
        researcher_id: ctx.role === "coordinator" ? ctx.memberId : null,
        sponsors_found: 0,
      })
      .select("id, name, tier, research_status, sponsor_page_url, researcher_id")
      .single();
    if (error) throw new Error(`peer_fests: ${error.message}`);
    fest = data as Row;
  }
  const festId = s(fest.id);

  const listed = new Set(c.sponsors.filter((x) => x.festId === festId).map((x) => x.key));
  const rows: Row[] = [];
  let skipped = 0;
  let alreadyKnown = 0;
  for (const sp of input.sponsors) {
    const key = norm(sp.name);
    if (!key || listed.has(key)) {
      skipped += 1;
      continue;
    }
    listed.add(key);
    const known = c.crm.has(key) || c.lead.has(key);
    if (known) alreadyKnown += 1;
    rows.push({
      peer_fest_id: festId,
      brand_name: sp.name.trim(),
      sponsor_tier: sp.tier,
      year: sp.year,
      source_url: input.sourceUrl,
      evidence_note: `Listed on the fest's sponsors page${sp.tier ? ` (${sp.tier})` : ""}${known ? ". Already in our CRM or lead list" : ""}`,
      status: known ? "duplicate" : "new",
      is_simulated: false,
    });
  }
  if (rows.length > 0) {
    const { error } = await sb.from("peer_fest_sponsors").insert(rows);
    if (error) throw new Error(`peer_fest_sponsors: ${error.message}`);
  }
  const total = c.sponsors.filter((x) => x.festId === festId).length + rows.length;
  const patch: Row = { sponsors_found: total, updated_at: new Date().toISOString() };
  if (s(fest.research_status) === "todo") patch.research_status = "researching";
  if (!fest.sponsor_page_url && input.sourceUrl) patch.sponsor_page_url = input.sourceUrl;
  if (!fest.researcher_id && ctx.role === "coordinator" && ctx.memberId) patch.researcher_id = ctx.memberId;
  const { error: upErr } = await sb.from("peer_fests").update(patch).eq("id", festId);
  if (upErr) throw new Error(`peer_fests: ${upErr.message}`);
  return { festId, festName: s(fest.name), added: rows.length - alreadyKnown, alreadyKnown, skipped, sponsorsNow: total };
}