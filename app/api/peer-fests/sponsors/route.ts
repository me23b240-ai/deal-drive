import { z } from "zod";
import { parseBody } from "@/lib/api/parse";
import { apiFail, apiOk } from "@/lib/api/respond";
import { getCtx } from "@/lib/db/queries/ctx";
import { addSponsors } from "@/lib/db/queries/peerfest-scrape";

export const dynamic = "force-dynamic";

const Body = z.object({
  role: z.enum(["head", "coordinator"]).optional(),
  sourceUrl: z.string().trim().max(500).nullish(),
  fest: z.object({
    festId: z.string().max(64).optional(),
    name: z.string().trim().max(120).optional(),
    tier: z.enum(["iit", "iim", "other"]).optional(),
    city: z.string().trim().max(80).optional(),
    institution: z.string().trim().max(160).optional(),
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    url: z.string().trim().max(500).optional(),
  }),
  sponsors: z
    .array(z.object({ name: z.string().trim().min(2).max(80), tier: z.string().trim().max(60).nullable(), year: z.number().int().min(2015).max(2030).nullable() }))
    .min(1)
    .max(120),
});

/** Saves the ticked names into peer_fest_sponsors (status new, or duplicate when already a company or lead). */
export async function POST(req: Request) {
  try {
    const b = await parseBody(req, Body);
    const ctx = await getCtx(b.role);
    return apiOk(await addSponsors(ctx, { fest: b.fest, sourceUrl: b.sourceUrl ?? null, sponsors: b.sponsors }));
  } catch (error) {
    return apiFail(error);
  }
}