import Link from "next/link";
import { Header } from "@/components/shell/Header";
import { PeerFestsPanel } from "@/components/coordinator/PeerFestsPanel";
import { TimelineStrip } from "@/components/coordinator/TimelineStrip";
import { ToastProvider } from "@/components/coordinator/ui";
import { getCtx } from "@/lib/db/queries/ctx";
import { listFests } from "@/lib/db/queries/crm-peers";
import { toIstDate } from "@/lib/domain/bizdays";
import { SAARANG_END, SAARANG_START } from "@/lib/model/peerfest";

export const dynamic = "force-dynamic";

export default async function PeerFestsPage() {
  const ctx = await getCtx("coordinator");
  const header = <Header role="coordinator" eventId={ctx.eventId} memberId={ctx.memberId} />;
  if (!ctx.memberId) {
    return (
      <div className="min-h-full">
        {header}
        <main className="p-6 text-sm text-muted">Pick a coordinator from the header first.</main>
      </div>
    );
  }
  const { fests, error } = await listFests(ctx);
  const event = {
    name: ctx.event.name,
    start: ctx.event.starts_at ? toIstDate(ctx.event.starts_at) : SAARANG_START,
    end: ctx.event.ends_at ? toIstDate(ctx.event.ends_at) : SAARANG_END,
  };
  return (
    <ToastProvider>
      <div className="min-h-full">
        {header}
        <main className="flex flex-col gap-4 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-lg font-semibold">Peer-fest research</h1>
            <Link className="text-sm text-accent underline" href="/coordinator">
              Back to my day
            </Link>
          </div>
          {error ? (
            <p role="alert" className="rounded-lg border border-border bg-card p-6 text-sm text-danger">{error}</p>
          ) : (
            <>
              <TimelineStrip fests={fests.filter((f) => f.startsOn && f.endsOn).map((f) => ({ id: f.id, name: f.name, start: f.startsOn as string, end: f.endsOn as string, mine: f.mine }))} event={event} />
              <PeerFestsPanel fests={fests} event={event} locked={ctx.isLocked} />
            </>
          )}
        </main>
      </div>
    </ToastProvider>
  );
}