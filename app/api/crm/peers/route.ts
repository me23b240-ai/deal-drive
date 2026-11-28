import { z } from "zod";
import { apiFail, apiOk } from "@/lib/api/respond";
import { parseBody } from "@/lib/api/parse";
import { getCtx } from "@/lib/db/queries/ctx";
import { addSponsor, claimFest, logResearchTime, makeLead, setFestStatus } from "@/lib/db/queries/crm-peers";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("claim"), festId: z.string().min(1) }),
  z.object({ action: z.literal("status"), festId: z.string().min(1), status: z.enum(["researching", "done"]) }),
  z.object({
    action: z.literal("add_sponsor"),
    festId: z.string().min(1),
    name: z.string().max(200),
    sector: z.string().max(100).nullish(),
    tier: z.string().max(100).nullish(),
    year: z.number().int().nullish(),
    sourceUrl: z.string().max(500).nullish(),
    evidenceNote: z.string().max(500).nullish(),
  }),
  z.object({ action: z.literal("make_lead"), sponsorId: z.string().min(1) }),
  z.object({ action: z.literal("log_time"), festId: z.string().min(1), hours: z.number(), note: z.string().max(300).nullish() }),
]);

export async function POST(req: Request) {
  try {
    const ctx = await getCtx("coordinator");
    const b = await parseBody(req, schema);
    switch (b.action) {
      case "claim":
        await claimFest(ctx, b.festId);
        return apiOk({ saved: true });
      case "status":
        await setFestStatus(ctx, b.festId, b.status);
        return apiOk({ saved: true });
      case "add_sponsor":
        await addSponsor(ctx, b.festId, { name: b.name, sector: b.sector ?? null, tier: b.tier ?? null, year: b.year ?? null, sourceUrl: b.sourceUrl ?? null, evidenceNote: b.evidenceNote ?? null });
        return apiOk({ saved: true });
      case "make_lead":
        return apiOk(await makeLead(ctx, b.sponsorId));
      case "log_time":
        await logResearchTime(ctx, b.festId, b.hours, b.note ?? null);
        return apiOk({ saved: true });
    }
  } catch (error) {
    return apiFail(error);
  }
}