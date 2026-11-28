import { z } from "zod";
import { apiFail, apiOk } from "@/lib/api/respond";
import { parseBody } from "@/lib/api/parse";
import { getCtx } from "@/lib/db/queries/ctx";
import { logAsk, markGiven, startFromIntro } from "@/lib/db/queries/crm-intros";
import { INTRO_TYPES } from "@/lib/domain/intros";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ask"), askedOfType: z.enum(INTRO_TYPES), askedOfName: z.string().max(200), targetBrand: z.string().max(200), note: z.string().max(500).nullish() }),
  z.object({ action: z.literal("given"), id: z.string().min(1) }),
  z.object({ action: z.literal("start"), id: z.string().min(1) }),
]);

export async function POST(req: Request) {
  try {
    const ctx = await getCtx("coordinator");
    const b = await parseBody(req, schema);
    switch (b.action) {
      case "ask":
        await logAsk(ctx, b);
        return apiOk({ saved: true });
      case "given":
        await markGiven(ctx, b.id);
        return apiOk({ saved: true });
      case "start":
        return apiOk(await startFromIntro(ctx, b.id));
    }
  } catch (error) {
    return apiFail(error);
  }
}