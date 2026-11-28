"use client";

import { useState } from "react";
import type { CreatorCounts, CreatorView } from "@/lib/db/queries/crm-creators";
import { CREATOR_LABELS, dmUrl, nextCreatorStatuses } from "@/lib/domain/creators";
import { formatInr } from "@/lib/domain/money";
import type { CreatorPreview } from "@/lib/import/creators";
import { BTN, BTN_PRIMARY, CARD, INPUT, LABEL } from "./styles";
import type { ApiResult } from "./types";
import { Modal, useToast } from "./ui";
import { useMutation } from "./use-mutation";

const SELECT = "min-h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground disabled:cursor-not-allowed disabled:opacity-50";
type Form = { handle: string; name: string; niche: string; followers: string; city: string; rate: string; notes: string };
const EMPTY: Form = { handle: "", name: "", niche: "", followers: "", city: "", rate: "", notes: "" };
const toNumber = (v: string): number | null => (v.trim() ? Number(v.replace(/[,\s]/g, "")) : null);

function CreatorForm({ initial, id, onDone }: { initial: Form; id: string | null; onDone: () => void }) {
  const { run, busy } = useMutation();
  const [f, setF] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof Form, v: string) => setF((p) => ({ ...p, [k]: v }));

  async function save() {
    setError(null);
    const followers = toNumber(f.followers);
    const rate = toNumber(f.rate);
    if ((followers !== null && Number.isNaN(followers)) || (rate !== null && Number.isNaN(rate))) return setError("Followers and rate must be numbers.");
    const body = { action: id ? "update" : "add", id, handle: f.handle, name: f.name, niche: f.niche, followers, city: f.city, rateInr: rate, notes: f.notes };
    const res = await run("/api/crm/creators", "POST", body, id ? "Creator updated" : "Creator added", { silentError: true });
    if (res.ok) onDone();
    else setError(res.error);
  }

  const field = (k: keyof Form, label: string, hint?: string) => (
    <div key={k}>
      <label className={LABEL} htmlFor={`cr-${k}`}>{label}</label>
      <input id={`cr-${k}`} className={INPUT} value={f[k]} placeholder={hint} onChange={(e) => set(k, e.target.value)} />
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      {field("handle", "Instagram handle *", "@name or the profile link")}
      {field("name", "Name")}
      {field("niche", "Niche", "e.g. Food, Fitness, Tech")}
      <div className="grid grid-cols-2 gap-3">
        {field("followers", "Followers")}
        {field("city", "City")}
      </div>
      {field("rate", "Agreed or quoted rate (INR)", "needed before you can confirm")}
      <div>
        <label className={LABEL} htmlFor="cr-notes">Notes</label>
        <textarea id="cr-notes" className={`${INPUT} min-h-16 py-2`} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <button type="button" className={BTN} onClick={onDone} disabled={busy}>Cancel</button>
        <button type="button" className={BTN_PRIMARY} onClick={save} disabled={busy || !f.handle.trim()}>{busy ? "Saving..." : "Save"}</button>
      </div>
    </div>
  );
}

function DmDialog({ creator, locked, onClose }: { creator: CreatorView; locked: boolean; onClose: () => void }) {
  const { run, busy } = useMutation();
  const { push } = useToast();
  const [text, setText] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setError(null);
    const res = await run<{ dm: string; warning: string | null }>("/api/crm/creators", "POST", { action: "dm", id: creator.id }, undefined, { silentError: true });
    if (res.ok) {
      setText(res.data.dm);
      setWarning(res.data.warning);
    } else setError(res.error);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      push("success", "DM copied. Paste it into Instagram.");
    } catch {
      setError("Copying failed. Select the text and copy it by hand.");
    }
  }
  async function logSent() {
    setError(null);
    const res = await run<{ warnings: string[] }>("/api/crm/creators", "POST", { action: "dm_sent", id: creator.id }, "DM logged. A follow-up task was added.", { silentError: true });
    if (res.ok) setNotes(res.data.warnings);
    else setError(res.error);
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">The DM is written from this roster row only. Nothing is sent from here: copy it, open the chat, send it yourself, then press Log DM sent.</p>
      {warning ? <p role="status" className="rounded-lg border border-approx/40 bg-approx/10 p-3 text-sm text-approx">{warning}</p> : null}
      <div>
        <label className={LABEL} htmlFor="dm-text">DM to @{creator.handle}</label>
        <textarea id="dm-text" className={`${INPUT} min-h-32 py-2`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Press Generate DM" />
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {notes.map((n) => (<p key={n} className="text-xs text-muted">{n}</p>))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BTN_PRIMARY} disabled={locked || busy} onClick={generate}>{text ? "Regenerate" : "Generate DM"}</button>
        <button type="button" className={BTN} disabled={!text} onClick={copy}>Copy</button>
        <button type="button" className={BTN} onClick={() => window.open(dmUrl(creator.handle), "_blank", "noopener")}>Open DM</button>
        <button type="button" className={BTN} disabled={locked || busy || creator.status !== "to_dm"} title={creator.status !== "to_dm" ? "A DM is already logged" : undefined} onClick={logSent}>Log DM sent</button>
      </div>
      <div className="flex justify-end"><button type="button" className={BTN} onClick={onClose}>Close</button></div>
    </div>
  );
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const { run, busy } = useMutation();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<(CreatorPreview & { filename: string }) | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function doPreview() {
    if (!file) return;
    setLoading(true);
    setError(null);
    setPreview(null);
    const fd = new FormData();
    fd.set("file", file);
    try {
      const res = await fetch("/api/crm/creators/preview", { method: "POST", body: fd });
      const json = (await res.json().catch(() => null)) as ApiResult<CreatorPreview & { filename: string }> | null;
      if (json && json.ok) {
        setPreview(json.data);
        setSelected(new Set(json.data.rows.filter((r) => !r.issues.some((i) => i.level === "error")).map((r) => r.rowNumber)));
      } else setError(json && !json.ok ? json.error : "The preview failed. Try again.");
    } catch {
      setError("Network error. Try again.");
    }
    setLoading(false);
  }
  async function commit() {
    if (!preview) return;
    setError(null);
    const rows = preview.rows.filter((r) => selected.has(r.rowNumber)).map((r) => ({ handle: r.input.handle, name: r.input.name, niche: r.input.niche, followers: r.input.followers, city: r.input.city, rateInr: r.input.rateInr, notes: r.input.notes }));
    const res = await run<{ imported: number; skipped: number }>("/api/crm/creators", "POST", { action: "import", rows }, "Creators imported", { silentError: true });
    if (res.ok) onClose();
    else setError(res.error);
  }
  const toggle = (n: number) => setSelected((prev) => { const next = new Set(prev); if (next.has(n)) next.delete(n); else next.add(n); return next; });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Columns: Handle, Name, Niche, Followers, City, Rate, Notes (case does not matter; 12.5k works for followers). <a className="text-accent underline" href="/api/crm/creators/template">Download the template</a>
      </p>
      <input type="file" accept=".csv,.xlsx" className={INPUT} aria-label="Creator file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <div><button type="button" className={BTN} disabled={!file || loading} onClick={doPreview}>{loading ? "Reading..." : "Preview"}</button></div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {preview ? (
        <>
          <p className="text-sm">{preview.summary.total} rows: <span className="text-success">{preview.summary.ready} ready</span>, <span className="text-danger">{preview.summary.errors} will be skipped</span>.</p>
          <ul className="max-h-72 overflow-auto rounded-lg border border-border text-sm">
            {preview.rows.map((r) => {
              const bad = r.issues.some((i) => i.level === "error");
              return (
                <li key={r.rowNumber} className="flex items-start gap-2 border-b border-border/60 px-3 py-2">
                  <input type="checkbox" aria-label={`Import row ${r.rowNumber}`} disabled={bad} checked={selected.has(r.rowNumber)} onChange={() => toggle(r.rowNumber)} />
                  <span>@{r.input.handle} {r.input.name ? `(${r.input.name})` : ""}
                    {r.issues.map((i, k) => (<span key={k} className={`block text-xs ${i.level === "error" ? "text-danger" : "text-approx"}`}>{i.text}</span>))}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex justify-end gap-2">
            <button type="button" className={BTN} onClick={onClose}>Cancel</button>
            <button type="button" className={BTN_PRIMARY} disabled={busy || selected.size === 0} onClick={commit}>{busy ? "Importing..." : `Import ${selected.size}`}</button>
          </div>
        </>
      ) : null}
    </div>
  );
}

type Dialog = { kind: "add" } | { kind: "edit"; id: string } | { kind: "dm"; id: string } | { kind: "import" } | null;

export function CreatorRoster({ rows, counts, error, locked }: { rows: CreatorView[]; counts: CreatorCounts; error: string | null; locked: boolean }) {
  const { run, busy } = useMutation();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const close = () => setDialog(null);
  const current = dialog && "id" in dialog ? rows.find((r) => r.id === dialog.id) ?? null : null;

  if (error) return <div className={`${CARD} p-6 text-sm text-danger`}>{error}</div>;

  async function changeStatus(id: string, to: string) {
    setNotice(null);
    const res = await run("/api/crm/creators", "POST", { action: "status", id, to }, "Status updated", { silentError: true });
    if (!res.ok) setNotice(res.error);
  }

  const stat = (label: string, n: number) => (<span className="rounded-full border border-border px-3 py-1 text-xs">{label} <strong className="tabular-nums">{n}</strong></span>);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">Creators you are reaching out to for paid collaborations. DMs are drafted for you, but you send them yourself. Nothing is sent or scraped from Instagram.</p>
      <div className="flex flex-wrap items-center gap-2">
        {stat("To DM", counts.toDm)}{stat("DM sent", counts.dmSent)}{stat("Replied", counts.replied)}{stat("Confirmed", counts.confirmed)}{stat("Declined", counts.declined)}
        <span className="ml-auto flex gap-2">
          <button type="button" className={BTN} disabled={locked} onClick={() => setDialog({ kind: "import" })}>Import CSV</button>
          <button type="button" className={BTN_PRIMARY} disabled={locked} onClick={() => setDialog({ kind: "add" })}>Add creator</button>
        </span>
      </div>
      {notice ? <p role="alert" className="text-sm text-danger">{notice}</p> : null}

      <section className={`${CARD} overflow-x-auto`} aria-label="Creator roster">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-border text-xs text-muted">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">Creator</th>
              <th scope="col" className="px-3 py-2 text-left font-medium">Niche</th>
              <th scope="col" className="px-3 py-2 text-left font-medium">Followers</th>
              <th scope="col" className="px-3 py-2 text-left font-medium">City</th>
              <th scope="col" className="px-3 py-2 text-left font-medium">Rate</th>
              <th scope="col" className="px-3 py-2 text-left font-medium">Status</th>
              <th scope="col" className="px-3 py-2 text-left font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (<tr><td colSpan={7} className="px-3 py-10 text-center text-muted">No creators yet. Add one or import a CSV.</td></tr>) : null}
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border/60 align-top">
                <td className="px-3 py-2">
                  <span className="font-medium">@{r.handle}</span>
                  {r.name ? <span className="block text-xs text-muted">{r.name}</span> : null}
                  {r.notes ? <span className="block max-w-56 truncate text-xs text-muted" title={r.notes}>{r.notes}</span> : null}
                </td>
                <td className="px-3 py-2 text-xs">{r.niche ?? "-"}</td>
                <td className="px-3 py-2 text-xs tabular-nums">{r.followers === null ? "-" : r.followers.toLocaleString("en-IN")}</td>
                <td className="px-3 py-2 text-xs">{r.city ?? "-"}</td>
                <td className="px-3 py-2 text-xs tabular-nums">{r.rateInr === null ? "-" : formatInr(r.rateInr)}</td>
                <td className="px-3 py-2">
                  <select aria-label={`Status of @${r.handle}`} className={SELECT} value={r.status} disabled={locked || busy || nextCreatorStatuses(r.status).length === 0} onChange={(e) => changeStatus(r.id, e.target.value)}>
                    <option value={r.status}>{CREATOR_LABELS[r.status]}</option>
                    {nextCreatorStatuses(r.status).map((s) => (<option key={s} value={s}>{CREATOR_LABELS[s]}</option>))}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    <button type="button" className={BTN} onClick={() => setDialog({ kind: "dm", id: r.id })}>DM</button>
                    <button type="button" className={BTN} disabled={locked} onClick={() => setDialog({ kind: "edit", id: r.id })}>Edit</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Modal open={dialog?.kind === "add"} onClose={close} title="Add a creator">
        <CreatorForm initial={EMPTY} id={null} onDone={close} />
      </Modal>
      <Modal open={dialog?.kind === "edit" && current !== null} onClose={close} title={current ? `Edit @${current.handle}` : "Edit creator"}>
        {current ? <CreatorForm id={current.id} onDone={close} initial={{ handle: current.handle, name: current.name ?? "", niche: current.niche ?? "", followers: current.followers === null ? "" : String(current.followers), city: current.city ?? "", rate: current.rateInr === null ? "" : String(current.rateInr), notes: current.notes ?? "" }} /> : null}
      </Modal>
      <Modal open={dialog?.kind === "dm" && current !== null} onClose={close} title={current ? `DM @${current.handle}` : "DM"}>
        {current ? <DmDialog creator={current} locked={locked} onClose={close} /> : null}
      </Modal>
      <Modal open={dialog?.kind === "import"} onClose={close} title="Import creators">
        <ImportDialog onClose={close} />
      </Modal>
    </div>
  );
}