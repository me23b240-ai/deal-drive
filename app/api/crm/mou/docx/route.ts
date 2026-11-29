import { deriveStatePin } from "@/lib/domain/mou-template";
import { apiFail } from "@/lib/api/respond";
import { ValidationError } from "@/lib/db/errors";
import { getCtx } from "@/lib/db/queries/ctx";
import { getMouState } from "@/lib/db/queries/crm-mou";
import { POST_EVENT_REPORT_LINE, validateMou } from "@/lib/domain/mou-template";
import { buildMouDocx, type MouFields as DocFields } from "@/lib/mou/fill";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Builds the Word file from the SAVED MoU details, so what is downloaded is what was saved and checked. */
export async function GET(req: Request) {
  try {
    const ctx = await getCtx("coordinator");
    const brandId = new URL(req.url).searchParams.get("brandId");
    if (!brandId) throw new ValidationError("Missing company.");
    const state = await getMouState(ctx, brandId);
    if (!state.saved) throw new ValidationError("Save the MoU details first.");
    const f = state.fields;
    const first = Object.values(validateMou(f))[0];
    if (first) throw new ValidationError(first);
    const statePin = f.statePin?.trim() || deriveStatePin(f.officialAddress);
    if (!statePin) throw new ValidationError("Add a 6-digit PIN code at the end of the official address, then download.");

    const doc: DocFields = {
      companyName: f.brandName,
      address: f.officialAddress,
      statePin,
      tagName: f.tagline || f.brandName,
      brandName: f.brandName,
      deliverables: [...f.deliverables.map((d) => (d.qty > 1 ? `${d.qty} x ${d.name}` : d.name)), POST_EVENT_REPORT_LINE],
      amountInr: f.amountInr,
      paymentTerms: f.terms as DocFields["paymentTerms"],
      signingAuthority: f.signatoryName,
      designation: f.signatoryDesignation,
    };
    const result = buildMouDocx(doc);
    return new Response(new Uint8Array(result.buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${result.fileName}"`,
        "X-Needs-Review": result.needsReview ? "1" : "0",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiFail(error);
  }
}