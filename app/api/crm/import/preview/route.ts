import { apiFail, apiOk } from "@/lib/api/respond";
import { ValidationError } from "@/lib/db/errors";
import { getCtx } from "@/lib/db/queries/ctx";
import { previewImport } from "@/lib/db/queries/crm-import";
import { CHANNELS, type ChannelCode } from "@/lib/domain/channels";

export const runtime = "nodejs";
const MAX_BYTES = 2_000_000;

export async function POST(req: Request) {
  try {
    const ctx = await getCtx("coordinator");
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ValidationError("Choose a file first.");
    if (file.size > MAX_BYTES) throw new ValidationError("That file is larger than 2 MB.");
    const channelRaw = form.get("channel");
    const sectorRaw = form.get("sector");
    const channel = typeof channelRaw === "string" && (CHANNELS as readonly string[]).includes(channelRaw) ? (channelRaw as ChannelCode) : null;
    const sector = typeof sectorRaw === "string" && sectorRaw.trim() ? sectorRaw.trim().slice(0, 100) : null;
    const buffer = Buffer.from(await file.arrayBuffer());
    return apiOk(await previewImport(ctx, { name: file.name, buffer }, { channel, sector }));
  } catch (error) {
    return apiFail(error);
  }
}