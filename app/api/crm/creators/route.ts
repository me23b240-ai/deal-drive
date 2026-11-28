import { z } from "zod";
import { apiFail, apiOk } from "@/lib/api/respond";
import { parseBody } from "@/lib/api/parse";
import { getCtx } from "@/lib/db/queries/ctx";
import { addCreator, generateCreatorDm, importCreators, logDmSent, setCreatorStatus, updateCreator } from "@/lib/db/queries/crm-creators";
import { CREATOR_STATUSES } from "@/lib/domain/creators";

export const maxDuration = 60;

const opt = (max: number) => z.string().max(max).nullish().transform((v) => (v && v.trim() ? v.trim() : null));
const whole = z.number().int().nonnegative().nullish().transform((v) => v ?? null);
const fields = z.object({ handle: z.string().min(1, "Enter the Instagram handle.").max(100), name: opt(100), niche: opt(100), followers: whole, city: opt(100), rateInr: whole, notes: opt(1000) });

const schema = z.discriminatedUnion("action", [
  fields.extend({ action: z.literal("add") }),
  fields.extend({ action: z.literal("update"), id: z.string().min(1) }),
  z.object({ action: z.literal("status"), id: z.string().min(1), to: z.enum(CREATOR_STATUSES) }),
  z.object({ action: z.literal("dm"), id: z.string().min(1) }),
  z.object({ action: z.literal("dm_sent"), id: z.string().min(1) }),
  z.object({ action: z.literal("import"), rows: z.array(fields).min(1).max(300) }),
]);

export async function POST(req: Request) {
  try {
    const ctx = await getCtx("coordinator");
    const b = await parseBody(req, schema);
    switch (b.action) {
      case "add":
        return apiOk(await addCreator(ctx, b));
      case "update":
        await updateCreator(ctx, b.id, b);
        return apiOk({ saved: true });
      case "status":
        await setCreatorStatus(ctx, b.id, b.to);
        return apiOk({ saved: true });
      case "dm":
        return apiOk(await generateCreatorDm(ctx, b.id));
      case "dm_sent":
        return apiOk(await logDmSent(ctx, b.id));
      case "import":
        return apiOk(await importCreators(ctx, b.rows));
    }
  } catch (error) {
    return apiFail(error);
  }
}