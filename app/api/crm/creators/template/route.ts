import { creatorTemplateCsv } from "@/lib/import/creators";

export function GET() {
  return new Response(creatorTemplateCsv(), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="creator-roster-template.csv"' },
  });
}