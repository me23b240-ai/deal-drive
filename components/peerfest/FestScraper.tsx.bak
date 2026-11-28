"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Role = "head" | "coordinator";
type Cand = { name: string; tier: string | null; year: number | null; verified: boolean; existsAs: "crm" | "lead" | "this_fest" | null; seenAtOtherFests: number };
type Preview = { source: "page" | "text" | "image"; finalUrl: string | null; needsRender: boolean; message: string | null; candidates: Cand[]; dropped: number };
type Row = Cand & { pick: boolean };
type Api<T> = { ok: boolean; data?: T; error?: string };

const INPUT = "w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none";
const BTN = "rounded-md bg-teal-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-50";
const BTN2 = "rounded-md border border-slate-600 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50";

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json()) as Api<T>;
  if (!json.ok || !json.data) throw new Error(json.error ?? "Something went wrong");
  return json.data;
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Could not read that file."));
    r.readAsDataURL(file);
  });
}

export function FestScraper({ role, fests }: { role: Role; fests: { id: string; name: string }[] }) {
  const router = useRouter();
  const [festId, setFestId] = useState(fests[0]?.id ?? "new");
  const [newFest, setNewFest] = useState({ name: "", tier: "iit", city: "", startsOn: "" });
  const [url, setUrl] = useState("");
  const [pasted, setPasted] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const festName = festId === "new" ? newFest.name : (fests.find((f) => f.id === festId)?.name ?? "");

  function show(p: Preview) {
    setPreview(p);
    setRows(p.candidates.map((c) => ({ ...c, pick: c.existsAs === null })));
    setMsg(p.message && p.candidates.length === 0 ? { kind: "err", text: p.message } : null);
  }

  async function find(extra: { text?: string; imageBase64?: string; imageMime?: string }) {
    setBusy(true);
    setMsg(null);
    try {
      const body = { role, festId: festId === "new" ? undefined : festId, festName, ...(extra.text || extra.imageBase64 ? extra : { url }) };
      show(await post<Preview>("/api/peer-fests/scrape", body));
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  async function onImage(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 3_500_000) {
      setMsg({ kind: "err", text: "Use a PNG, JPG or WebP screenshot under 3.5 MB." });
      return;
    }
    await find({ imageBase64: await toBase64(file), imageMime: file.type });
  }

  async function add() {
    const picked = rows.filter((r) => r.pick && r.name.trim().length >= 2);
    if (picked.length === 0) return;
    setBusy(true);
    try {
      const fest = festId === "new" ? { name: newFest.name, tier: newFest.tier as "iit" | "iim" | "other", city: newFest.city || undefined, startsOn: newFest.startsOn || undefined, url: url || undefined } : { festId };
      const r = await post<{ festName: string; added: number; alreadyKnown: number; skipped: number; sponsorsNow: number }>("/api/peer-fests/sponsors", {
        role,
        fest,
        sourceUrl: preview?.finalUrl ?? (url || null),
        sponsors: picked.map((r) => ({ name: r.name.trim(), tier: r.tier, year: r.year })),
      });
      setMsg({ kind: "ok", text: `Added ${r.added} new sponsors to ${r.festName}${r.alreadyKnown ? `, ${r.alreadyKnown} were already in our CRM or leads` : ""}${r.skipped ? `, ${r.skipped} were already listed` : ""}. ${r.sponsorsNow} sponsors listed now.` });
      setPreview(null);
      setRows([]);
      router.refresh();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Failed" });
    } finally {
      setBusy(false);
    }
  }

  const label = (r: Row): string | null =>
    r.existsAs === "crm" ? "Already a company" : r.existsAs === "lead" ? "Already a lead" : r.existsAs === "this_fest" ? "Already listed here" : null;

  return (
    <div className="space-y-4 rounded-xl border border-slate-700 bg-slate-950 p-4 text-slate-100">
      <div>
        <div className="text-sm font-semibold text-white">Add sponsors from a fest link</div>
        <div className="text-xs text-slate-400">Paste the sponsors page. You review the names before anything is saved.</div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <select className={INPUT} value={festId} onChange={(e) => setFestId(e.target.value)}>
          {fests.map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
          <option value="new">New fest...</option>
        </select>
        <input className={INPUT} placeholder="https://fest-site.com/sponsors" value={url} onChange={(e) => setUrl(e.target.value)} />
      </div>

      {festId === "new" && (
        <div className="grid gap-2 sm:grid-cols-4">
          <input className={INPUT} placeholder="Fest name" value={newFest.name} onChange={(e) => setNewFest({ ...newFest, name: e.target.value })} />
          <select className={INPUT} value={newFest.tier} onChange={(e) => setNewFest({ ...newFest, tier: e.target.value })}>
            <option value="iit">IIT</option>
            <option value="iim">IIM</option>
            <option value="other">Other</option>
          </select>
          <input className={INPUT} placeholder="City" value={newFest.city} onChange={(e) => setNewFest({ ...newFest, city: e.target.value })} />
          <input className={INPUT} type="date" value={newFest.startsOn} onChange={(e) => setNewFest({ ...newFest, startsOn: e.target.value })} />
        </div>
      )}

      <button className={BTN} disabled={busy || !url.trim() || (festId === "new" && !newFest.name.trim())} onClick={() => find({})}>
        {busy ? "Reading..." : "Find sponsors"}
      </button>

      {preview?.needsRender && (
        <div className="space-y-2 rounded-lg border border-amber-600/50 bg-amber-950/30 p-3">
          <div className="text-sm text-amber-200">{preview.message}</div>
          <textarea className={`${INPUT} h-28`} placeholder="Paste the page text here" value={pasted} onChange={(e) => setPasted(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2">
            <button className={BTN2} disabled={busy || !pasted.trim()} onClick={() => find({ text: pasted })}>Read pasted text</button>
            <label className={`${BTN2} cursor-pointer`}>
              Upload a screenshot
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void onImage(e.target.files?.[0])} />
            </label>
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs text-slate-400">
            {rows.length} names found{preview?.dropped ? `, ${preview.dropped} dropped because they were not in the page text` : ""}.
            {preview?.source === "image" ? " Read from a screenshot: check each spelling." : ""}
          </div>
          <div className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-slate-800 p-2">
            {rows.map((r, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={r.pick} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, pick: e.target.checked } : x)))} />
                <input className={`${INPUT} py-1`} value={r.name} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <span className="w-36 shrink-0 truncate text-xs text-slate-400">{r.tier ?? ""}</span>
                {label(r) && <span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">{label(r)}</span>}
                {r.seenAtOtherFests > 0 && <span className="shrink-0 rounded bg-teal-900/60 px-2 py-0.5 text-[11px] text-teal-300">At {r.seenAtOtherFests} other fest{r.seenAtOtherFests > 1 ? "s" : ""}</span>}
              </div>
            ))}
          </div>
          <button className={BTN} disabled={busy || !rows.some((r) => r.pick)} onClick={add}>
            Add {rows.filter((r) => r.pick).length} sponsors
          </button>
        </div>
      )}

      {msg && <div className={msg.kind === "ok" ? "text-sm text-teal-400" : "text-sm text-red-400"}>{msg.text}</div>}
    </div>
  );
}