import { getServiceClient } from "@/lib/db/client";
import { assertWritable, requireMember } from "@/lib/db/guards";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/db/errors";
import { validResearchHours, validateSponsor, type SponsorInput } from "@/lib/domain/peerfest-ui";
import type { Ctx } from "@/lib/types";
import { makeLead as headMakeLead } from "./head-a-peerfests";
import { listTeam } from "./team";

export type SponsorView = { id: string; name: string; sector: string | null; tier: string | null; year: number | null; sourceUrl: string | null; evidenceNote: string | null; status: string };
export type FestView = {
  id: string;
  name: string;
  institution: string | null;
  city: string | null;
  tier: string | null;
  startsOn: string | null;
  endsOn: string | null;
  url: string | null;
  status: string;
  researcherName: string | null;
  mine: boolean;
  sponsorCount: number;
  sponsors: SponsorView[];
};

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

export async function listFests(ctx: Ctx): Promise<{ fests: FestView[]; error: string | null }> {
  const me = requireMember(ctx);
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("peer_fests")
    .select("id, name, institution, city, tier, starts_on, ends_on, sponsor_page_url, research_status, researcher_id")
    .eq("event_id", ctx.eventId)
    .order("starts_on", { ascending: true, nullsFirst: false });
  if (error) return { fests: [], error: `Peer fests couldn't be loaded: ${error.message}` };
  const fests = data ?? [];
  const nameOf = new Map((await listTeam(ctx.eventId)).map((m) => [m.id, m.name]));

  const sponsors: Record<string, unknown>[] = [];
  const ids = fests.map((f) => String(f.id));
  for (let i = 0; i < ids.length; i += 100) {
    const { data: s, error: sErr } = await supabase
      .from("peer_fest_sponsors")
      .select("id, peer_fest_id, brand_name, sector, sponsor_tier, year, source_url, evidence_note, status")
      .in("peer_fest_id", ids.slice(i, i + 100));
    if (sErr) return { fests: [], error: `Sponsors couldn't be loaded: ${sErr.message}` };
    sponsors.push(...(s ?? []));
  }

  return {
    error: null,
    fests: fests.map((f) => {
      const mine = f.researcher_id === me;
      const own = sponsors.filter((s) => s.peer_fest_id === f.id);
      return {
        id: String(f.id),
        name: String(f.name),
        institution: str(f.institution),
        city: str(f.city),
        tier: str(f.tier),
        startsOn: str(f.starts_on),
        endsOn: str(f.ends_on),
        url: str(f.sponsor_page_url),
        status: String(f.research_status),
        researcherName: f.researcher_id ? nameOf.get(String(f.researcher_id)) ?? "Another coordinator" : null,
        mine,
        sponsorCount: own.length,
        sponsors: mine
          ? own.map((s) => ({ id: String(s.id), name: String(s.brand_name), sector: str(s.sector), tier: str(s.sponsor_tier), year: typeof s.year === "number" ? s.year : null, sourceUrl: str(s.source_url), evidenceNote: str(s.evidence_note), status: String(s.status ?? "") }))
          : [],
      };
    }),
  };
}

async function myFest(ctx: Ctx, festId: string) {
  const me = requireMember(ctx);
  const { data, error } = await getServiceClient().from("peer_fests").select("id, event_id, name, researcher_id").eq("id", festId).maybeSingle();
  if (error) throw new Error(`peer_fests: ${error.message}`);
  if (!data || data.event_id !== ctx.eventId) throw new NotFoundError("Fest not found.");
  if (data.researcher_id !== me) throw new ForbiddenError("Claim this fest before working on it.");
  return data;
}

export async function claimFest(ctx: Ctx, festId: string): Promise<void> {
  assertWritable(ctx);
  const me = requireMember(ctx);
  const { data, error } = await getServiceClient()
    .from("peer_fests")
    .update({ researcher_id: me, research_status: "researching", updated_at: new Date().toISOString() })
    .eq("id", festId)
    .eq("event_id", ctx.eventId)
    .eq("research_status", "todo")
    .is("researcher_id", null)
    .select("id");
  if (error) throw new Error(`peer_fests: ${error.message}`);
  if (!data || data.length === 0) throw new ValidationError("Someone else has just claimed this fest.");
}

export async function setFestStatus(ctx: Ctx, festId: string, status: "researching" | "done"): Promise<void> {
  assertWritable(ctx);
  await myFest(ctx, festId);
  const { error } = await getServiceClient().from("peer_fests").update({ research_status: status, updated_at: new Date().toISOString() }).eq("id", festId);
  if (error) throw new Error(`peer_fests: ${error.message}`);
}

/** Manual entry. The link scraper adds sponsors through its own route. */
export async function addSponsor(ctx: Ctx, festId: string, input: SponsorInput): Promise<void> {
  assertWritable(ctx);
  await myFest(ctx, festId);
  const problem = validateSponsor(input);
  if (problem) throw new ValidationError(problem);
  const supabase = getServiceClient();
  const { error } = await supabase.from("peer_fest_sponsors").insert({
    peer_fest_id: festId,
    brand_name: input.name.trim(),
    sector: input.sector?.trim() || null,
    sponsor_tier: input.tier?.trim() || null,
    year: input.year,
    source_url: input.sourceUrl?.trim() || null,
    evidence_note: input.evidenceNote?.trim() || null,
    is_simulated: false,
  });
  if (error) throw new Error(`peer_fest_sponsors: ${error.message}`);
  const { count } = await supabase.from("peer_fest_sponsors").select("id", { count: "exact", head: true }).eq("peer_fest_id", festId);
  await supabase.from("peer_fests").update({ sponsors_found: count ?? 0, updated_at: new Date().toISOString() }).eq("id", festId);
}

/** Runs the Head board's existing lead logic (duplicate checks and statuses) for a sponsor on a fest this coordinator researched. */
export async function makeLead(ctx: Ctx, sponsorId: string): Promise<{ duplicate: boolean }> {
  assertWritable(ctx);
  const { data: s, error } = await getServiceClient().from("peer_fest_sponsors").select("id, peer_fest_id, status").eq("id", sponsorId).maybeSingle();
  if (error) throw new Error(`peer_fest_sponsors: ${error.message}`);
  if (!s) throw new NotFoundError("Sponsor not found.");
  await myFest(ctx, String(s.peer_fest_id));
  if (s.status === "imported") throw new ValidationError("This sponsor is already a lead candidate.");
  return headMakeLead({ ...ctx, role: "head" }, sponsorId);
}

/** Research time is logged as a finished task, never as outreach. */
export async function logResearchTime(ctx: Ctx, festId: string, hours: number, note: string | null): Promise<void> {
  assertWritable(ctx);
  const me = requireMember(ctx);
  const fest = await myFest(ctx, festId);
  if (!validResearchHours(hours)) throw new ValidationError("Enter between 0.25 and 12 hours.");
  const { error } = await getServiceClient().from("tasks").insert({
    event_id: ctx.eventId,
    title: `Research: ${String(fest.name)}`,
    description: `${hours} hours${note?.trim() ? `: ${note.trim()}` : ""}`,
    owner_id: me,
    created_by: me,
    due_date: ctx.todayIst,
    status: "done",
    completed_at: new Date().toISOString(),
    source: "peer_fest",
  });
  if (error) throw new Error(`tasks: ${error.message}`);
}