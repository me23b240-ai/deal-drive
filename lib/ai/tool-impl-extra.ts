import { ForbiddenError } from "@/lib/db/errors";
import { scopeOwner } from "@/lib/db/guards";
import type { Ctx } from "@/lib/types";
import { getApprovalBoard } from "@/lib/db/queries/head-a-approvals";
import { fetchAll, num } from "@/lib/db/queries/page";
import { listTeam } from "@/lib/db/queries/team";
import { getDealDesk } from "@/lib/db/queries/views";
import { festTiming } from "@/lib/model/peerfest";

type Row = Record<string, unknown>;
type Args = Record<string, unknown>;
export type ExtraResult = { handled: false } | { handled: true; data: unknown };

const HEAD_ONLY = new Set(["get_lead_pool", "get_peer_fests", "get_approvals_queue", "get_cash_kind_breakdown"]);
const s = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
const limitOf = (v: unknown, dflt = 15): number => Math.max(1, Math.min(40, Math.round(typeof v === "number" && Number.isFinite(v) ? v : dflt)));

function countBy(rows: Row[], key: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = s(r[key]) || "(none)";
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** Leads imported or mined but not yet turned into companies. */
async function leadPool(ctx: Ctx): Promise<unknown> {
  const rows = await fetchAll<Row>("lead_candidates", "id, brand_name, sector, source_channel, signal_tag, status, assigned_brand_id, import_batch", { event_id: ctx.eventId });
  const live = rows.filter((r) => r.status !== "duplicate" && r.status !== "not_fit");
  const waiting = rows.filter((r) => r.status === "new");
  return {
    total: rows.length,
    byStatus: countBy(rows, "status"),
    qualifiedCandidates: live.length,
    waitingToBeAssigned: waiting.length,
    waitingByChannel: countBy(waiting, "source_channel"),
    waitingBySignal: countBy(waiting, "signal_tag"),
    waitingSample: waiting.slice(0, 12).map((r) => ({ brand: s(r.brand_name), channel: s(r.source_channel), signal: s(r.signal_tag) || null })),
    note: "Qualified means not marked duplicate or not a fit. Bet 5 needs 20 qualified candidates by 4 Dec; the upside trigger is 25 extra qualified peer-fest leads by 11 Dec.",
  };
}

async function peerFests(ctx: Ctx): Promise<unknown> {
  const [fests, sponsorRows, team] = await Promise.all([
    fetchAll<Row>("peer_fests", "id, name, institution, city, tier, starts_on, ends_on, sponsor_page_url, research_status, researcher_id, sponsors_found", { event_id: ctx.eventId }),
    fetchAll<Row>("peer_fest_sponsors", "peer_fest_id, brand_name, status, is_simulated", {}),
    listTeam(ctx.eventId),
  ]);
  const ids = new Set(fests.map((f) => s(f.id)));
  const sponsors = sponsorRows.filter((r) => ids.has(s(r.peer_fest_id)));
  const nameOf = new Map(team.map((m) => [m.id, m.name]));
  const perFest = fests.map((f) => {
    const mine = sponsors.filter((r) => s(r.peer_fest_id) === s(f.id));
    const startsOn = f.starts_on ? s(f.starts_on) : null;
    return {
      fest: s(f.name),
      institution: s(f.institution),
      tier: s(f.tier),
      city: s(f.city),
      startsOn,
      timingVsSaarang: festTiming(startsOn),
      researchStatus: s(f.research_status),
      researcher: f.researcher_id ? (nameOf.get(s(f.researcher_id)) ?? "unknown") : null,
      sponsorsListed: mine.length,
      sponsorsByStatus: countBy(mine, "status"),
      hasSponsorPage: Boolean(f.sponsor_page_url),
    };
  });
  return {
    fests: perFest,
    totalFests: fests.length,
    byResearchStatus: countBy(fests, "research_status"),
    byTiming: countBy(perFest.map((p) => ({ t: p.timingVsSaarang ?? "unknown" })), "t"),
    totalSponsorsListed: sponsors.length,
    simulatedSponsors: sponsors.filter((r) => r.is_simulated === true).length,
    note: "Sponsors marked simulated are SIM demo data, not real sponsor lists.",
  };
}

async function approvalsQueue(ctx: Ctx, a: Args): Promise<unknown> {
  const board = await getApprovalBoard(ctx);
  const n = limitOf(a.limit);
  return { pendingCount: board.pending.length, pending: board.pending.slice(0, n), recentDecisions: board.recent.slice(0, 8) };
}

type DeskLike = { company: string; stage: string; proposed_inr: number; mou_sent_at?: string | null; mou_lag_bdays?: number | null };

async function mouStatus(ctx: Ctx): Promise<unknown> {
  const rows = (await getDealDesk(ctx)) as unknown as DeskLike[];
  const sent = rows
    .filter((r) => r.mou_sent_at)
    .map((r) => ({ company: r.company, stage: r.stage, proposedInr: num(r.proposed_inr), mouSentAt: s(r.mou_sent_at), lagBusinessDays: num(r.mou_lag_bdays) }))
    .sort((x, y) => y.lagBusinessDays - x.lagBusinessDays);
  return {
    mouSentAndUnsigned: sent.length,
    over5BusinessDays: sent.filter((r) => r.lagBusinessDays > 5).length,
    deals: sent,
    rule: "Target: MoU signed within 5 business days of being sent. Yes-to-MoU-sent should be within 1 business day.",
  };
}

async function cashKind(ctx: Ctx): Promise<unknown> {
  const [deals, items] = await Promise.all([
    fetchAll<Row>("deals", "id, stage, proposed_value_inr, signed_value_inr, signed_cash_inr, signed_in_kind_inr", { event_id: ctx.eventId }),
    fetchAll<Row>("deal_items", "deal_id, price_inr, paid_in, cost_offset_category, is_ugc", {}),
  ]);
  const signedIds = new Set(deals.filter((d) => d.stage === "partner_confirmed").map((d) => s(d.id)));
  const dealIds = new Set(deals.map((d) => s(d.id)));
  const mine = items.filter((i) => dealIds.has(s(i.deal_id)));
  const sum = (rows: Row[], f: (r: Row) => boolean): number => rows.filter(f).reduce((t, r) => t + num(r.price_inr), 0);
  const signedItems = mine.filter((i) => signedIds.has(s(i.deal_id)));
  const costOffset = signedItems.filter((i) => i.paid_in === "kind_cost_offset");
  const byCategory: Record<string, number> = {};
  for (const i of costOffset) byCategory[s(i.cost_offset_category) || "unspecified"] = (byCategory[s(i.cost_offset_category) || "unspecified"] ?? 0) + num(i.price_inr);
  const itemTotal = sum(signedItems, () => true);
  return {
    signedDeals: signedIds.size,
    signedCashAtDealLevelInr: deals.filter((d) => signedIds.has(s(d.id))).reduce((t, d) => t + num(d.signed_cash_inr), 0),
    signedInKindAtDealLevelInr: deals.filter((d) => signedIds.has(s(d.id))).reduce((t, d) => t + num(d.signed_in_kind_inr), 0),
    signedLineItemsCashInr: sum(signedItems, (i) => i.paid_in === "cash" || !i.paid_in),
    signedLineItemsKindGoodiesInr: sum(signedItems, (i) => i.paid_in === "kind_goodies"),
    signedLineItemsCostOffsetInr: sum(costOffset, () => true),
    costAvoidedByCategoryInr: byCategory,
    ugcShareOfSignedLineItemsRate: itemTotal > 0 ? sum(signedItems, (i) => i.is_ugc === true) / itemTotal : null,
    dealsWithLineItems: new Set(mine.map((i) => s(i.deal_id))).size,
    totalDeals: deals.length,
    note: "Cost offset (hotel, flights, production) saves money but is not cash and does not count toward cash before the fest. Line items exist only for deals built in the slab builder.",
  };
}

async function checklistProgress(ctx: Ctx, a: Args): Promise<unknown> {
  const owner = scopeOwner(ctx, null);
  const eq: Record<string, string> = { event_id: ctx.eventId };
  if (owner) eq.owner_id = owner;
  const [deals, brands, items] = await Promise.all([
    fetchAll<Row>("deals", "id, brand_id, stage", eq),
    fetchAll<Row>("brands", "id, name", { event_id: ctx.eventId }),
    fetchAll<Row>("deal_checklist_items", "deal_id, phase, title, done, due_on", {}),
  ]);
  const dealIds = new Set(deals.map((d) => s(d.id)));
  const brandName = new Map(brands.map((b) => [s(b.id), s(b.name)]));
  const company = new Map(deals.map((d) => [s(d.id), brandName.get(s(d.brand_id)) ?? "Unknown"]));
  const mine = items.filter((i) => dealIds.has(s(i.deal_id)));
  if (mine.length === 0) return { note: "No checklist rows exist yet for these deals. They are created per deal in the deal screens.", deals: deals.length };
  const per = deals
    .map((d) => {
      const rows = mine.filter((i) => s(i.deal_id) === s(d.id));
      const close = rows.filter((r) => r.phase === "close");
      const deliver = rows.filter((r) => r.phase === "deliver");
      return {
        company: company.get(s(d.id)) ?? "Unknown",
        stage: s(d.stage),
        closeDone: close.filter((r) => r.done === true).length,
        closeTotal: close.length,
        deliverDone: deliver.filter((r) => r.done === true).length,
        deliverTotal: deliver.length,
        openSteps: rows.filter((r) => r.done !== true).length,
      };
    })
    .filter((p) => p.closeTotal + p.deliverTotal > 0)
    .sort((x, y) => y.openSteps - x.openSteps);
  const overdue = mine
    .filter((i) => i.done !== true && i.due_on && s(i.due_on) < ctx.todayIst)
    .map((i) => ({ company: company.get(s(i.deal_id)) ?? "Unknown", step: s(i.title), dueOn: s(i.due_on), phase: s(i.phase) }));
  const n = limitOf(a.limit);
  return { dealsWithChecklists: per.length, overdueSteps: overdue.length, deals: per.slice(0, n), overdue: overdue.slice(0, n) };
}

async function introLog(ctx: Ctx): Promise<unknown> {
  const owner = scopeOwner(ctx, null);
  const eq: Record<string, string> = { event_id: ctx.eventId };
  if (owner) eq.owner_id = owner;
  const rows = await fetchAll<Row>("intros", "id, asked_of_type, asked_of_name, target_brand, asked_on, given", eq);
  const given = rows.filter((r) => r.given === true).length;
  const types = [...new Set(rows.map((r) => s(r.asked_of_type)))];
  return {
    asks: rows.length,
    given,
    yieldRate: rows.length > 0 ? given / rows.length : null,
    byAskedOfType: types.map((t) => {
      const mine = rows.filter((r) => s(r.asked_of_type) === t);
      const g = mine.filter((r) => r.given === true).length;
      return { type: t, asks: mine.length, given: g, yieldRate: mine.length > 0 ? g / mine.length : null };
    }),
    sampleNote: rows.length < 10 ? "Fewer than 10 asks: the Bet 4 scale and stop rules need at least 10, so treat the yield as directional." : "Enough asks for the Bet 4 rules.",
  };
}

async function creatorPipeline(ctx: Ctx): Promise<unknown> {
  const owner = scopeOwner(ctx, null);
  const eq: Record<string, string> = { event_id: ctx.eventId };
  if (owner) eq.owner_id = owner;
  const rows = await fetchAll<Row>("creators", "id, handle, niche, followers, city, status, rate_inr", eq);
  const confirmed = rows.filter((r) => r.status === "confirmed");
  return {
    total: rows.length,
    byStatus: countBy(rows, "status"),
    confirmed: confirmed.map((r) => ({ handle: s(r.handle), niche: s(r.niche) || null, followers: num(r.followers), rateInr: r.rate_inr === null ? null : num(r.rate_inr) })),
    confirmedFollowers: confirmed.reduce((t, r) => t + num(r.followers), 0),
    note: "Bet 3 (UGC and creator bundles) needs a confirmed creator roster before bundles can be sold.",
  };
}

export async function runExtraTool(ctx: Ctx, name: string, a: Args): Promise<ExtraResult> {
  if (HEAD_ONLY.has(name) && ctx.role !== "head") throw new ForbiddenError(`${name} is head only.`);
  switch (name) {
    case "get_lead_pool": return { handled: true, data: await leadPool(ctx) };
    case "get_peer_fests": return { handled: true, data: await peerFests(ctx) };
    case "get_approvals_queue": return { handled: true, data: await approvalsQueue(ctx, a) };
    case "get_mou_status": return { handled: true, data: await mouStatus(ctx) };
    case "get_cash_kind_breakdown": return { handled: true, data: await cashKind(ctx) };
    case "get_checklist_progress": return { handled: true, data: await checklistProgress(ctx, a) };
    case "get_intro_log": return { handled: true, data: await introLog(ctx) };
    case "get_creator_pipeline": return { handled: true, data: await creatorPipeline(ctx) };
    default: return { handled: false };
  }
}