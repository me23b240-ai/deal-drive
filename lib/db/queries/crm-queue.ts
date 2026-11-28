import { requireMember } from "@/lib/db/guards";
import { CHANNEL_LABELS, type ChannelCode } from "@/lib/domain/channels";
import type { Ctx } from "@/lib/types";
import { fetchAll } from "./page";

export type QueueLead = {
  id: string;
  company: string;
  sector: string | null;
  signal: string | null;
  source: string | null;
  angle: string | null;
  duplicate: { ownerName: string; mine: boolean } | null;
};

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

/** Companies the head assigned to me that are still at To Contact. The head's assign step already checked for duplicates. */
export async function getMyQueue(ctx: Ctx): Promise<{ leads: QueueLead[]; error: string | null }> {
  const me = requireMember(ctx);
  try {
    const [brands, leads] = await Promise.all([
      fetchAll<Record<string, unknown>>("brands", "id, name, sector, crm_status, created_at", { event_id: ctx.eventId, owner_id: me }),
      fetchAll<Record<string, unknown>>("lead_candidates", "id, brand_name, sector, source_channel, signal_tag, peer_sponsor_id, assigned_brand_id, status", { event_id: ctx.eventId, status: "assigned" }),
    ]);
    const leadByBrand = new Map(leads.filter((l) => l.assigned_brand_id).map((l) => [String(l.assigned_brand_id), l]));
    const out: QueueLead[] = brands
      .filter((b) => b.crm_status === "to_contact" && leadByBrand.has(String(b.id)))
      .map((b) => {
        const l = leadByBrand.get(String(b.id)) as Record<string, unknown>;
        const signal = str(l.signal_tag);
        const channel = str(l.source_channel);
        return {
          id: String(b.id),
          company: String(b.name),
          sector: str(b.sector) ?? str(l.sector),
          signal,
          source: channel ? CHANNEL_LABELS[channel as ChannelCode] ?? channel : null,
          angle: l.peer_sponsor_id ? "They sponsored a peer fest, so open with that." : signal ? `Open with the signal: ${signal}.` : null,
          duplicate: null,
        };
      });
    return { leads: out, error: null };
  } catch (error) {
    return { leads: [], error: error instanceof Error ? error.message : "The queue couldn't be loaded." };
  }
}