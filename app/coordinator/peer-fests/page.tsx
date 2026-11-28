import { FestScraper } from "@/components/peerfest/FestScraper";
import { getCtx } from "@/lib/db/queries/ctx";
import { fetchAll } from "@/lib/db/queries/page";

export default async function Page() {
  const ctx = await getCtx("coordinator");
  const fests = await fetchAll<{ id: string; name: string }>("peer_fests", "id, name", { event_id: ctx.eventId });
  return (
    <div className="mx-auto max-w-3xl p-4">
      <FestScraper role="coordinator" fests={fests} />
    </div>
  );
}