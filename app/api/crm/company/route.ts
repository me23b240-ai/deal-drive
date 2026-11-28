import { apiFail, apiOk } from "@/lib/api/respond";
import { parseBody } from "@/lib/api/parse";
import { rowSchema } from "@/lib/api/import-schema";
import { getCtx } from "@/lib/db/queries/ctx";
import { addCompany } from "@/lib/db/queries/crm-import";

export async function POST(req: Request) {
  try {
    const ctx = await getCtx("coordinator");
    return apiOk(await addCompany(ctx, await parseBody(req, rowSchema)));
  } catch (error) {
    return apiFail(error);
  }
}