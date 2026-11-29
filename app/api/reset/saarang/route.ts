import { revalidatePath } from "next/cache";
import { z } from "zod";
import { apiFail, apiOk } from "@/lib/api/respond";
import { ForbiddenError, ValidationError } from "@/lib/db/errors";
import { assertWritable, requireHead } from "@/lib/db/guards";
import { getCtx } from "@/lib/db/queries/ctx";
import { RESET_EVENT, RESET_STEPS, resetEnabled } from "@/lib/seed/reset-plan";
import { runResetStep } from "@/lib/seed/reset-demo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.object({ step: z.enum(RESET_STEPS), confirm: z.literal("RESET") });

export async function POST(request: Request) {
  try {
    if (!resetEnabled(process.env)) throw new ForbiddenError("Demo reset is switched off on this server.");
    const ctx = await getCtx("head");
    requireHead(ctx);
    assertWritable(ctx);
    if (ctx.eventId !== RESET_EVENT) throw new ValidationError("Switch to the Saarang 2027 event first. Reset only applies to it.");
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new ValidationError("Type RESET to confirm.");
    const result = await runResetStep(parsed.data.step);
    if (parsed.data.step !== "clear") revalidatePath("/", "layout");
    return apiOk(result);
  } catch (error) {
    return apiFail(error);
  }
}