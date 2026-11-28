"use client";

import Link from "next/link";
import { useState } from "react";
import { CHANNELS, CHANNEL_LABELS, type ChannelCode } from "@/lib/domain/channels";
import { parseInr } from "@/lib/domain/money";
import { guessFromLinkedinUrl, type PreviewResult } from "@/lib/import/rows";
import { BTN, BTN_PRIMARY, CARD, INPUT, LABEL } from "./styles";
import type { ApiResult } from "./types";
import { useToast } from "./ui";
import { callApi, useMutation } from "./use-mutation";

const EMPTY = { company: "", contactName: "", role: "", email: "", phone: "", linkedinUrl: "", sector: "", channel: "", tier: "", amount: "", notes: "", url: "", headline: "" };

function AddCompany({ locked }: { locked: boolean }) {
  const { run, busy } = useMutation();
  const [f, setF] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [ai, setAi] = useState(false);
  const set = (k: keyof typeof EMPTY, v: string) => setF((prev) => ({ ...prev, [k]: v }));

  function fromUrl() {
    const g = guessFromLinkedinUrl(f.url);
    if (g.kind === "unknown" || !g.url) return setNote("That doesn't look like a LinkedIn profile or company link.");
    setF((prev) => ({ ...prev, linkedinUrl: g.url ?? "", ...(g.kind === "person" ? { contactName: g.name ?? prev.contactName } : { company: g.name ?? prev.company }) }));
    setNote("Guessed from the link text only (nothing was fetched). Please check the spelling.");
  }

  async function extract() {
    setNote(null);
    setAi(true);
    const res = await callApi<{ name: string | null; role: string | null; company: string | null }>("/api/crm/extract-profile", "POST", { text: f.headline });
    setAi(false);
    if (!res.ok) return setNote(res.error);
    const p = res.data;
    setF((prev) => ({ ...prev, contactName: p.name ?? prev.contactName, role: p.role ?? prev.role, company: p.company ?? prev.company }));
    setNote(p.name || p.role || p.company ? "Filled what was clearly in the text. Please check it." : "Nothing clear to extract. Type the details in by hand.");
  }

  async function submit() {
    setError(null);
    setAddedId(null);
    if (!f.company.trim()) return setError("Enter the company name.");
    let amount: number | null = null;
    if (f.amount.trim()) {
      amount = parseInr(f.amount);
      if (amount === null) return setError("Couldn't read that amount.");
    }
    const body = {
      company: f.company, contactName: f.contactName, role: f.role, email: f.email, phone: f.phone, linkedinUrl: f.linkedinUrl,
      sector: f.sector, channel: f.channel || null, tier: f.tier || null, approxAmountInr: amount, status: "to_contact", notes: f.notes,
    };
    const res = await run<{ id: string }>("/api/crm/company", "POST", body, "Company added", { silentError: true });
    if (res.ok) {
      setAddedId(res.data.id);
      setF(EMPTY);
      setNote(null);
    } else setError(res.error);
  }

  const field = (k: keyof typeof EMPTY, label: string, props?: { type?: string }) => (
    <div key={k}>
      <label className={LABEL} htmlFor={`add-${k}`}>
        {label}
      </label>
      <input id={`add-${k}`} className={INPUT} type={props?.type} value={f[k]} onChange={(e) => set(k, e.target.value)} disabled={locked} />
    </div>
  );

  return (
    <div className={`${CARD} flex flex-col gap-4 p-4`}>
      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">Start from a LinkedIn link or a pasted headline (optional)</summary>
        <div className="mt-3 grid gap-3">
          <p className="text-xs text-muted">We never open LinkedIn. The link is read as text, and the AI only sees what you paste.</p>
          <div className="flex gap-2">
            <input className={INPUT} placeholder="https://www.linkedin.com/in/..." value={f.url} onChange={(e) => set("url", e.target.value)} aria-label="LinkedIn link" />
            <button type="button" className={BTN} onClick={fromUrl}>
              Fill from link
            </button>
          </div>
          <textarea className={`${INPUT} min-h-16 py-2`} placeholder="Paste a headline, e.g. 'Name | Marketing Manager at Company'" value={f.headline} onChange={(e) => set("headline", e.target.value)} aria-label="Profile headline" />
          <div>
            <button type="button" className={BTN} disabled={ai || !f.headline.trim()} onClick={extract}>
              {ai ? "Reading..." : "Extract with AI"}
            </button>
          </div>
        </div>
      </details>
      {note ? <p role="status" className="text-sm text-muted">{note}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {field("company", "Company *")}
        {field("contactName", "Contact name")}
        {field("role", "Role")}
        {field("email", "Email", { type: "email" })}
        {field("phone", "Phone")}
        {field("linkedinUrl", "LinkedIn URL")}
        {field("sector", "Sector (e.g. FMCG, Fintech)")}
        {field("amount", "Approx. amount (INR, optional)")}
        <div>
          <label className={LABEL} htmlFor="add-channel">
            Channel
          </label>
          <select id="add-channel" className={INPUT} value={f.channel} onChange={(e) => set("channel", e.target.value)} disabled={locked}>
            <option value="">Not set</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="add-tier">
            Tier
          </label>
          <select id="add-tier" className={INPUT} value={f.tier} onChange={(e) => set("tier", e.target.value)} disabled={locked}>
            <option value="">Not set</option>
            <option value="large">Large</option>
            <option value="medium">Medium</option>
            <option value="small">Small</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="add-notes">
            Notes
          </label>
          <textarea id="add-notes" className={`${INPUT} min-h-16 py-2`} value={f.notes} onChange={(e) => set("notes", e.target.value)} disabled={locked} />
        </div>
      </div>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {addedId ? (
        <p role="status" className="text-sm text-success">
          Added. <Link className="underline" href={`/coordinator?company=${addedId}`}>Open it in the CRM</Link>
        </p>
      ) : null}
      <div>
        <button type="button" className={BTN_PRIMARY} disabled={locked || busy} onClick={submit}>
          {busy ? "Saving..." : "Add company"}
        </button>
      </div>
    </div>
  );
}

function UploadFile({ locked }: { locked: boolean }) {
  const { run, busy } = useMutation();
  const { push } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [channel, setChannel] = useState("");
  const [sector, setSector] = useState("");
  const [preview, setPreview] = useState<(PreviewResult & { filename: string }) | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function doPreview() {
    if (!file) return;
    setLoading(true);
    setError(null);
    setDone(null);
    setPreview(null);
    const fd = new FormData();
    fd.set("file", file);
    if (channel) fd.set("channel", channel);
    if (sector.trim()) fd.set("sector", sector.trim());
    try {
      const res = await fetch("/api/crm/import/preview", { method: "POST", body: fd });
      const json = (await res.json().catch(() => null)) as ApiResult<PreviewResult & { filename: string }> | null;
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
    const rows = preview.rows.filter((r) => selected.has(r.rowNumber)).map((r) => r.input);
    const res = await run<{ imported: number; skipped: number }>("/api/crm/import/commit", "POST", { filename: preview.filename, rows }, undefined, { silentError: true });
    if (res.ok) {
      const text = `Imported ${res.data.imported} ${res.data.imported === 1 ? "company" : "companies"}${res.data.skipped ? `, skipped ${res.data.skipped}` : ""}.`;
      push("success", text);
      setDone(text);
      setPreview(null);
      setFile(null);
    } else setError(res.error);
  }

  const toggle = (n: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  return (
    <div className={`${CARD} flex flex-col gap-4 p-4`}>
      <p className="text-sm text-muted">
        Use the template headers (case does not matter). Rows start as To Contact. Later statuses are set in the CRM, and an unknown status is flagged, never guessed.{" "}
        <a className="text-accent underline" href="/api/crm/import/template">
          Download the template
        </a>
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={LABEL} htmlFor="up-file">
            Excel or CSV file
          </label>
          <input id="up-file" type="file" accept=".csv,.xlsx" className={INPUT} disabled={locked} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="up-channel">
            Default channel (optional)
          </label>
          <select id="up-channel" className={INPUT} value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">None</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c as ChannelCode}>
                {CHANNEL_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="up-sector">
            Default sector (optional)
          </label>
          <input id="up-sector" className={INPUT} value={sector} onChange={(e) => setSector(e.target.value)} />
        </div>
      </div>
      <div>
        <button type="button" className={BTN} disabled={!file || loading || locked} onClick={doPreview}>
          {loading ? "Reading..." : "Preview"}
        </button>
      </div>

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {done ? <p role="status" className="text-sm text-success">{done}</p> : null}

      {preview ? (
        <section aria-label="Import preview" className="flex flex-col gap-3">
          <p className="text-sm">
            {preview.summary.total} rows: <span className="text-success">{preview.summary.ready} ready</span>, <span className="text-approx">{preview.summary.warnings} with warnings</span>,{" "}
            <span className="text-danger">{preview.summary.errors} will be skipped</span>.
            {preview.unrecognised.length ? <span className="text-muted"> Ignored columns: {preview.unrecognised.join(", ")}.</span> : null}
          </p>
          <div className="max-h-96 overflow-auto rounded-lg border border-border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="sticky top-0 bg-card text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left">Import</th>
                  <th scope="col" className="px-3 py-2 text-left">Row</th>
                  <th scope="col" className="px-3 py-2 text-left">Company</th>
                  <th scope="col" className="px-3 py-2 text-left">Contact</th>
                  <th scope="col" className="px-3 py-2 text-left">Notes</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => {
                  const hasError = r.issues.some((i) => i.level === "error");
                  return (
                    <tr key={r.rowNumber} className="border-t border-border/60 align-top">
                      <td className="px-3 py-2">
                        <input type="checkbox" aria-label={`Import row ${r.rowNumber}`} disabled={hasError} checked={selected.has(r.rowNumber)} onChange={() => toggle(r.rowNumber)} />
                      </td>
                      <td className="px-3 py-2 text-xs text-muted">{r.rowNumber}</td>
                      <td className="px-3 py-2">{r.input.company || "-"}</td>
                      <td className="px-3 py-2 text-xs">
                        {r.input.contactName ?? "-"}
                        {r.input.email ? <span className="block text-muted">{r.input.email}</span> : null}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {r.issues.map((i, k) => (
                          <span key={k} className={`block ${i.level === "error" ? "text-danger" : "text-approx"}`}>
                            {i.text}
                          </span>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div>
            <button type="button" className={BTN_PRIMARY} disabled={busy || selected.size === 0 || locked} onClick={commit}>
              {busy ? "Importing..." : `Import ${selected.size} ${selected.size === 1 ? "company" : "companies"}`}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function ImportPanel({ locked = false }: { locked?: boolean }) {
  const [mode, setMode] = useState<"one" | "file">("one");
  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Import method" className="flex gap-2">
        <button type="button" role="radio" aria-checked={mode === "one"} className={`${BTN} ${mode === "one" ? "border-accent" : ""}`} onClick={() => setMode("one")}>
          Add one company
        </button>
        <button type="button" role="radio" aria-checked={mode === "file"} className={`${BTN} ${mode === "file" ? "border-accent" : ""}`} onClick={() => setMode("file")}>
          Upload Excel or CSV
        </button>
      </div>
      {mode === "one" ? <AddCompany locked={locked} /> : <UploadFile locked={locked} />}
    </div>
  );
}