import { z } from "zod";
import { parseBody } from "@/lib/api/parse";
import { apiFail, apiOk } from "@/lib/api/respond";
import { ValidationError } from "@/lib/db/errors";
import { getCtx } from "@/lib/db/queries/ctx";
import { annotate } from "@/lib/db/queries/peerfest-scrape";
import { readImage, readText, scrapeUrl } from "@/lib/peerfest/scrape";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  role: z.enum(["head", "coordinator"]).optional(),
  festId: z.string().max(64).optional(),
  festName: z.string().trim().max(120).optional(),
  url: z.string().trim().max(500).optional(),
  text: z.string().max(60_000).optional(),
  imageBase64: z.string().max(5_000_000).optional(),
  imageMime: z.enum(["image/png", "image/jpeg", "image/webp"]).optional(),
});

/** Preview only: reads a sponsors page, pasted text or a screenshot. Nothing is saved here. */
export async function POST(req: Request) {
  try {
    const b = await parseBody(req, Body);
    const ctx = await getCtx(b.role);
    const name = b.festName ?? "";
    const result = b.url
      ? await scrapeUrl(b.url, name)
      : b.text?.trim()
        ? await readText(b.text, name)
        : b.imageBase64 && b.imageMime
          ? await readImage(b.imageBase64, b.imageMime, name)
          : null;
    if (!result) throw new ValidationError("Give a link, pasted text or a screenshot.");
    return apiOk({ ...result, candidates: await annotate(ctx, b.festId ?? null, result.candidates) });
  } catch (error) {
    return apiFail(error);
  }
}