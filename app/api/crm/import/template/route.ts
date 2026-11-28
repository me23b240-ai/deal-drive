import { templateCsv } from "@/lib/import/rows";

export function GET() {
  return new Response(templateCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="deal-drive-import-template.csv"',
    },
  });
}