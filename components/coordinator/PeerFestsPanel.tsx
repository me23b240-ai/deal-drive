"use client";

import { useState } from "react";
import type { FestView } from "@/lib/db/queries/crm-peers";
import { festTimingText, PEER_COMPLIANCE_NOTE } from "@/lib/domain/peerfest-ui";
import { fmtDay } from "./format";
import { ScrapeDialog } from "./ScrapeDialog";
import { BTN, BTN_PRIMARY, CARD, INPUT, LABEL } from "./styles";
import { useMutation } from "./use-mutation";

type EventDates = { name: string; start: string | null; end: string | null };
const SELECT = "min-h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground disabled:cursor-not-allowed disabled:opacity-50";
const STATUS_LABELS: Record<string, string> = { todo: "To do", researching: "Researching", done: "Done" };

function SponsorForm({ festId, locked }: { festId: string; locked: boolean }) {
  const { run, busy } = useMutation();
  const [f, setF] = useState({ name: "", sector: "", tier: "", year: "", sourceUrl: "", evidenceNote: "" });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  async function submit() {
    setError(null);
    const year = f.year.trim() ? Number(f.year) : null;
    const res = await run("/api/crm/peers", "POST", { action: "add_sponsor", festId, name: f.name, sector: f.sector || null, tier: f.tier || null, year: Number.isNaN(year) ? null : year, sourceUrl: f.sourceUrl || null, evidenceNote: f.evidenceNote || null }, "Sponsor added", { silentError: true });
    if (res.ok) setF({ name: "", sector: "", tier: "", year: "", sourceUrl: "", evidenceNote: "" });
    else setError(res.error);
  }
  return (
    <details className="mt-3 border-t border-border pt-3">
      <summary className="cursor-pointer text-sm font-medium">Add a sponsor by hand</summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div><label className={LABEL} htmlFor={`sp-n-${festId}`}>Sponsor</label><input id={`sp-n-${festId}`} className={INPUT} value={f.name} onChange={(e) => set("name", e.target.value)} disabled={locked} /></div>
        <div><label className={LABEL} htmlFor={`sp-s-${festId}`}>Sector</label><input id={`sp-s-${festId}`} className={INPUT} value={f.sector} onChange={(e) => set("sector", e.target.value)} disabled={locked} /></div>
        <div><label className={LABEL} htmlFor={`sp-t-${festId}`}>Sponsor tier</label><input id={`sp-t-${festId}`} className={INPUT} placeholder="e.g. Title, Associate" value={f.tier} onChange={(e) => set("tier", e.target.value)} disabled={locked} /></div>
        <div><label className={LABEL} htmlFor={`sp-y-${festId}`}>Year</label><input id={`sp-y-${festId}`} className={INPUT} inputMode="numeric" value={f.year} onChange={(e) => set("year", e.target.value)} disabled={locked} /></div>
        <div className="sm:col-span-2"><label className={LABEL} htmlFor={`sp-u-${festId}`}>Source link (public page)</label><input id={`sp-u-${festId}`} className={INPUT} placeholder="https://..." value={f.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} disabled={locked} /></div>
        <div className="sm:col-span-2"><label className={LABEL} htmlFor={`sp-e-${festId}`}>Evidence note</label><input id={`sp-e-${festId}`} className={INPUT} placeholder="Where exactly you saw it" value={f.evidenceNote} onChange={(e) => set("evidenceNote", e.target.value)} disabled={locked} /></div>
        {error ? <p role="alert" className="text-sm text-danger sm:col-span-2">{error}</p> : null}
        <div className="sm:col-span-2"><button type="button" className={BTN} disabled={locked || busy || !f.name.trim()} onClick={submit}>Add sponsor</button></div>
      </div>
    </details>
  );
}

function MyFest({ fest, event, locked }: { fest: FestView; event: EventDates; locked: boolean }) {
  const { run, busy } = useMutation();
  const [hours, setHours] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const timing = festTimingText({ start: fest.startsOn, end: fest.endsOn }, event, event.name);

  async function lead(id: string) {
    setError(null);
    const res = await run<{ duplicate: boolean }>("/api/crm/peers", "POST", { action: "make_lead", sponsorId: id }, undefined, { silentError: true });
    if (!res.ok) setError(res.error);
    else if (res.data.duplicate) setError("That company is already known (in the CRM or the lead list), so it was marked as a duplicate.");
  }
  async function logTime() {
    setError(null);
    const res = await run("/api/crm/peers", "POST", { action: "log_time", festId: fest.id, hours: Number(hours), note: note || null }, "Research time logged as a task", { silentError: true });
    if (res.ok) {
      setHours("");
      setNote("");
    } else setError(res.error);
  }

  return (
    <li className={`${CARD} p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-medium">{fest.name}</h3>
          <p className="text-xs text-muted">
            {[fest.institution, fest.city].filter(Boolean).join(", ")}
            {fest.institution || fest.city ? " | " : ""}
            {fest.startsOn ? `${fmtDay(fest.startsOn)}${fest.endsOn ? ` to ${fmtDay(fest.endsOn)}` : ""}` : "Dates not set"} | {timing.text}
          </p>
          {fest.url ? <a className="text-xs text-accent underline" href={fest.url} target="_blank" rel="noopener noreferrer">Sponsor page</a> : null}
        </div>
        <select aria-label={`Status of ${fest.name}`} className={SELECT} value={fest.status === "done" ? "done" : "researching"} disabled={locked || busy} onChange={(e) => run("/api/crm/peers", "POST", { action: "status", festId: fest.id, status: e.target.value }, "Status updated")}>
          <option value="researching">Researching</option>
          <option value="done">Done</option>
        </select>
      </div>

      {fest.sponsors.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          {fest.sponsors.map((s) => (
            <li key={s.id} className="flex flex-wrap items-start justify-between gap-2 text-sm">
              <span>
                {s.name}
                <span className="block text-xs text-muted">
                  {[s.sector, s.tier, s.year].filter(Boolean).join(" | ") || "No details"}
                  {s.sourceUrl ? <> | <a className="text-accent underline" href={s.sourceUrl} target="_blank" rel="noopener noreferrer">source</a></> : null}
                  {s.evidenceNote ? ` | ${s.evidenceNote}` : ""}
                </span>
              </span>
              {s.status === "imported" ? (
                <span className="text-xs text-success">Lead candidate</span>
              ) : s.status === "duplicate" ? (
                <span className="text-xs text-muted">Duplicate</span>
              ) : (
                <button type="button" className={BTN} disabled={locked || busy} onClick={() => lead(s.id)}>Make lead</button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">No sponsors recorded yet.</p>
      )}
      {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}

      <SponsorForm festId={fest.id} locked={locked} />

      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
        <div><label className={LABEL} htmlFor={`rt-h-${fest.id}`}>Research hours</label><input id={`rt-h-${fest.id}`} className={`${INPUT} w-24`} inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} disabled={locked} /></div>
        <div className="min-w-40 flex-1"><label className={LABEL} htmlFor={`rt-n-${fest.id}`}>What you covered (optional)</label><input id={`rt-n-${fest.id}`} className={INPUT} value={note} onChange={(e) => setNote(e.target.value)} disabled={locked} /></div>
        <button type="button" className={BTN} disabled={locked || busy || !hours.trim()} onClick={logTime}>Log research time</button>
      </div>
      <p className="mt-1 text-xs text-muted">Logged as a finished task. It is not counted as outreach.</p>
    </li>
  );
}

export function PeerFestsPanel({ fests, event, locked }: { fests: FestView[]; event: EventDates; locked: boolean }) {
  const { run, busy } = useMutation();
  const [error, setError] = useState<string | null>(null);
  const mine = fests.filter((f) => f.mine);
  const open = fests.filter((f) => !f.researcherName && f.status === "todo");
  const others = fests.filter((f) => !f.mine && f.researcherName);

  async function claim(id: string) {
    setError(null);
    const res = await run("/api/crm/peers", "POST", { action: "claim", festId: id }, "Fest claimed", { silentError: true });
    if (!res.ok) setError(res.error);
  }

  return (
    <div className="flex flex-col gap-4">
      <p role="note" className="rounded-lg border border-border bg-card p-3 text-sm text-muted">{PEER_COMPLIANCE_NOTE}</p>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}

      <section aria-label="My fests">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">My fests ({mine.length})</h2>
          <ScrapeDialog fests={mine.map((f) => ({ id: f.id, name: f.name }))} locked={locked} />
        </div>
        {mine.length === 0 ? <p className="text-sm text-muted">Claim a fest below to start researching its sponsors.</p> : null}
        <ul className="flex flex-col gap-3">
          {mine.map((f) => (
            <MyFest key={f.id} fest={f} event={event} locked={locked} />
          ))}
        </ul>
      </section>

      <section aria-label="Unclaimed fests">
        <h2 className="mb-2 text-sm font-semibold">Unclaimed ({open.length})</h2>
        {open.length === 0 ? <p className="text-sm text-muted">Nothing unclaimed right now.</p> : null}
        <ul className="grid gap-2 sm:grid-cols-2">
          {open.map((f) => {
            const t = festTimingText({ start: f.startsOn, end: f.endsOn }, event, event.name);
            return (
              <li key={f.id} className={`${CARD} flex items-start justify-between gap-2 p-3`}>
                <span className="text-sm">
                  <span className="block font-medium">{f.name}</span>
                  <span className="block text-xs text-muted">{f.startsOn ? fmtDay(f.startsOn) : "Dates not set"} | {t.text}</span>
                </span>
                <button type="button" className={BTN_PRIMARY} disabled={locked || busy} onClick={() => claim(f.id)}>Claim</button>
              </li>
            );
          })}
        </ul>
      </section>

      {others.length > 0 ? (
        <section aria-label="Claimed by others">
          <h2 className="mb-2 text-sm font-semibold">Claimed by others ({others.length})</h2>
          <ul className="flex flex-col gap-1 text-sm text-muted">
            {others.map((f) => (
              <li key={f.id}>{f.name}: {f.researcherName} ({STATUS_LABELS[f.status] ?? f.status}, {f.sponsorCount} sponsors)</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}