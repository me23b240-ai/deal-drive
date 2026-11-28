import type { QueueLead } from "@/lib/db/queries/crm-queue";
import { BTN, BTN_PRIMARY, CARD } from "./styles";

export function QueuePanel({ leads, error }: { leads: QueueLead[]; error: string | null; locked?: boolean }) {
  if (error) return <div className={`${CARD} p-6 text-sm text-danger`}>{error}</div>;
  return (
    <section aria-label="My queue" className="flex flex-col gap-3">
      <p className="text-sm text-muted">Companies the head assigned to you that are waiting for their first outreach. Draft the first mail, or open the company in the CRM.</p>
      {leads.length === 0 ? <div className={`${CARD} p-6 text-sm text-muted`}>Nothing waiting. The head assigns new leads.</div> : null}
      <ul className="grid gap-3 md:grid-cols-2">
        {leads.map((l) => (
          <li key={l.id} className={`${CARD} flex flex-col gap-2 p-4`}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-medium">{l.company}</h3>
              {l.signal ? <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">{l.signal}</span> : null}
            </div>
            <p className="text-xs text-muted">
              {l.sector ? `${l.sector} | ` : ""}Source: {l.source ?? "not recorded"}
            </p>
            {l.angle ? <p className="text-sm">Suggested angle: {l.angle}</p> : null}
            <div className="mt-1 flex gap-2">
              <a className={BTN_PRIMARY} href={`/coordinator?tab=drafts&company=${l.id}`}>
                Draft first mail
              </a>
              <a className={BTN} href={`/coordinator?company=${l.id}`}>
                Open in the CRM
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}