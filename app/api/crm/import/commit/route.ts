import { z } from "zod";
import { apiFail, apiOk } from "@/lib/api/respond";
import { parseBody } from "@/lib/api/parse";
import { rowSchema } from "@/lib/api/import-schema";
import { getCtx } from "@/lib/db/queries/ctx";
import { commitImport } from "@/lib/db/queries/crm-import";

const schema = z.object({ filename: z.string().min(1).max(200), rows: z.array(rowSchema).min(1).max(300) });

export async function POST(req: Request) {
  try {
    const ctx = await getCtx("coordinator");
    return apiOk(await commitImport(ctx, await parseBody(req, schema)));
  } catch (error) {
    return apiFail(error);
  }
}