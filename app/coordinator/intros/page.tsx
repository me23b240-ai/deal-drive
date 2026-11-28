import Link from "next/link";
import { Header } from "@/components/shell/Header";
import { IntroLog } from "@/components/coordinator/IntroLog";
import { ToastProvider } from "@/components/coordinator/ui";
import { getCtx } from "@/lib/db/queries/ctx";
import { getIntros } from "@/lib/db/queries/crm-intros";

export const dynamic = "force-dynamic";

export default async function IntrosPage() {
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
  const data = await getIntros(ctx);
  return (
    <ToastProvider>
      <div className="min-h-full">
        {header}
        <main className="flex flex-col gap-4 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-lg font-semibold">Intros and referrals</h1>
            <Link className="text-sm text-accent underline" href="/coordinator">
              Back to my day
            </Link>
          </div>
          <IntroLog rows={data.rows} yieldRows={data.yield} error={data.error} locked={ctx.isLocked} />
        </main>
      </div>
    </ToastProvider>
  );
}