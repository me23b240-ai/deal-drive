import { apiFail, apiOk } from "@/lib/api/respond";
import { ValidationError } from "@/lib/db/errors";
import { getCtx } from "@/lib/db/queries/ctx";
import { previewCreatorFile } from "@/lib/db/queries/crm-creators";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const ctx = await getCtx("coordinator");
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) throw new ValidationError("Choose a file first.");
    if (file.size > 2_000_000) throw new ValidationError("That file is larger than 2 MB.");
    return apiOk(await previewCreatorFile(ctx, { name: file.name, buffer: Buffer.from(await file.arrayBuffer()) }));
  } catch (error) {
    return apiFail(error);
  }
}