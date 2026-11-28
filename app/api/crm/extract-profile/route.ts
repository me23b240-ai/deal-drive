import { z } from "zod";
import { apiFail, apiOk } from "@/lib/api/respond";
import { parseBody } from "@/lib/api/parse";
import { extractProfile } from "@/lib/ai/profile";
import { GeminiUnavailable } from "@/lib/ai/gemini";
import { ValidationError } from "@/lib/db/errors";
import { getCtx } from "@/lib/db/queries/ctx";

export const maxDuration = 60;
const schema = z.object({ text: z.string().min(3, "Paste the headline text first.").max(1000) });

export async function POST(req: Request) {
  try {
    await getCtx("coordinator");
    const { text } = await parseBody(req, schema);
    try {
      return apiOk(await extractProfile(text));
    } catch (error) {
      if (error instanceof GeminiUnavailable) throw new ValidationError(`${error.message} Type the details in by hand instead.`);
      throw error;
    }
  } catch (error) {
    return apiFail(error);
  }
}