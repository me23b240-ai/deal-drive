"use client";

import Link from "next/link";
import { useState } from "react";
import type { IntroRow } from "@/lib/db/queries/crm-intros";
import { INTRO_LABELS, INTRO_TYPES, type IntroType, type YieldRow } from "@/lib/domain/intros";
import { fmtDay } from "./format";
import { BTN, BTN_PRIMARY, CARD, INPUT, LABEL } from "./styles";
import { useMutation } from "./use-mutation";

export function IntroLog({ rows, yieldRows, error, locked }: { rows: IntroRow[]; yieldRows: YieldRow[]; error: string | null; locked: boolean }) {
  const { run, busy } = useMutation();
  const [type, setType] = useState<IntroType>("alumni");
  const [who, setWho] = useState("");
  const [brand, setBrand] = useState("");
  const [note, setNote] = useState("");
  const [fail, setFail] = useState<string | null>(null);
  const [opened, setOpened] = useState<Record<string, string>>({});

  if (error) return <div className={`${CARD} p-6 text-sm text-danger`}>{error}</div>;

  async function ask() {
    setFail(null);
    const res = await run("/api/crm/intros", "POST", { action: "ask", askedOfType: type, askedOfName: who, targetBrand: brand, note: note || null }, "Intro ask logged", { silentError: true });
    if (res.ok) {
      setWho("");
      setBrand("");
      setNote("");
    } else setFail(res.error);
  }
  async function given(id: string) {
    setFail(null);
    const res = await run("/api/crm/intros", "POST", { action: "given", id }, "Marked as given", { silentError: true });
    if (!res.ok) setFail(res.error);
  }
  async function start(id: string) {
    setFail(null);
    const res = await run<{ brandId: string }>("/api/crm/intros", "POST", { action: "start", id }, "Company added as To Contact", { silentError: true });
    if (res.ok) setOpened((p) => ({ ...p, [id]: res.data.brandId }));
    else setFail(res.error);
  }

  const total = rows.length;
  const gotten = rows.filter((r) => r.given).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">Log one named ask at a time. There is no bulk mailing here.</p>

      <section className={`${CARD} p-4`} aria-label="Log an ask">
        <h2 className="mb-3 text-sm font-semibold">Log an ask</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor="in-type">Who you asked</label>
            <select id="in-type" className={INPUT} value={type} onChange={(e) => setType(e.target.value as IntroType)} disabled={locked}>
              {INTRO_TYPES.map((t) => (
                <option key={t} value={t}>{INTRO_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div><label className={LABEL} htmlFor="in-who">Their name</label><input id="in-who" className={INPUT} value={who} onChange={(e) => setWho(e.target.value)} disabled={locked} /></div>
          <div><label className={LABEL} htmlFor="in-brand">Brand you want an intro to</label><input id="in-brand" className={INPUT} value={brand} onChange={(e) => setBrand(e.target.value)} disabled={locked} /></div>
          <div><label className={LABEL} htmlFor="in-note">Note (optional)</label><input id="in-note" className={INPUT} value={note} onChange={(e) => setNote(e.target.value)} disabled={locked} /></div>
        </div>
        {fail ? <p role="alert" className="mt-2 text-sm text-danger">{fail}</p> : null}
        <div className="mt-3"><button type="button" className={BTN_PRIMARY} disabled={locked || busy || !who.trim() || !brand.trim()} onClick={ask}>Log ask</button></div>
      </section>

      <section className={`${CARD} p-4`} aria-label="Yield">
        <h2 className="mb-2 text-sm font-semibold">Yield ({gotten} of {total} asks gave an intro)</h2>
        {yieldRows.length === 0 ? <p className="text-sm text-muted">No asks yet.</p> : null}
        {yieldRows.length > 0 ? (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr><th scope="col" className="py-1 text-left font-medium">Asked</th><th scope="col" className="py-1 text-left font-medium">Asks</th><th scope="col" className="py-1 text-left font-medium">Intros given</th><th scope="col" className="py-1 text-left font-medium">Yield</th><th scope="col" className="py-1 text-left font-medium">Companies</th></tr>
            </thead>
            <tbody>
              {yieldRows.map((y) => (
                <tr key={y.type} className="border-t border-border/60">
                  <td className="py-1">{INTRO_LABELS[y.type]}</td><td className="py-1">{y.asks}</td><td className="py-1">{y.given}</td><td className="py-1">{y.yieldPct === null ? "-" : `${y.yieldPct}%`}</td><td className="py-1">{y.companies}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>

      <section aria-label="Asks">
        <h2 className="mb-2 text-sm font-semibold">Asks ({total})</h2>
        <ul className="flex flex-col gap-2">
          {rows.map((r) => {
            const id = opened[r.id] ?? r.brandId;
            return (
              <li key={r.id} className={`${CARD} flex flex-wrap items-start justify-between gap-2 p-3`}>
                <span className="text-sm">
                  <span className="block font-medium">{r.targetBrand}</span>
                  <span className="block text-xs text-muted">
                    Asked {r.askedOfName} ({INTRO_LABELS[r.askedOfType]}) on {fmtDay(r.askedOn)}
                    {r.given ? ` | intro given${r.givenOn ? ` ${fmtDay(r.givenOn)}` : ""}` : " | waiting"}
                    {r.note ? ` | ${r.note}` : ""}
                  </span>
                </span>
                <span className="flex gap-2">
                  {!r.given ? <button type="button" className={BTN} disabled={locked || busy} onClick={() => given(r.id)}>Intro given</button> : null}
                  {r.given && !id ? <button type="button" className={BTN_PRIMARY} disabled={locked || busy} onClick={() => start(r.id)}>Start outreach</button> : null}
                  {id ? <Link className="self-center text-sm text-accent underline" href={`/coordinator?company=${id}`}>Open company</Link> : null}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}