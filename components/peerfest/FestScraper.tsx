"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Role = "head" | "coordinator";
type Cand = { name: string; tier: string | null; year: number | null; verified: boolean; existsAs: "crm" | "lead" | "this_fest" | null; seenAtOtherFests: number };
type Preview = { source: "page" | "text" | "image"; finalUrl: string | null; needsRender: boolean; message: string | null; candidates: Cand[]; dropped: number };
type Row = Cand & { pick: boolean };
type Api<T> = { ok: boolean; data?: T; error?: string };

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";
const INPUT = `h-9 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground placeholder:text-muted disabled:opacity-50 ${FOCUS}`;
const TEXTAREA = `min-h-28 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm text-foreground placeholder:text-muted disabled:opacity-50 ${FOCUS}`;
const BTN = `min-h-11 rounded-[16px] bg-accent px-4 text-sm font-medium text-background disabled:opacity-50 focus-visible:outline-offset-2 ${FOCUS}`;
const BTN2 = `inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-xs hover:bg-border/40 disabled:opacity-50 ${FOCUS}`;
const CHIP = "shrink-0 rounded-full border px-2 py-0.5 text-xs";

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
    <div className="space-y-4 rounded-[16px] border border-border bg-card p-5 text-foreground">
      <div>
        <h2 className="text-sm font-semibold">Add sponsors from a fest link</h2>
        <p className="text-xs text-muted">Paste the sponsors page. You review the names before anything is saved.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="fs-fest" className="text-xs text-muted">Fest</label>
          <select id="fs-fest" className={INPUT} value={festId} onChange={(e) => setFestId(e.target.value)}>
            {fests.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
            <option value="new">New fest...</option>
          </select>
        </div>
        <div>
          <label htmlFor="fs-url" className="text-xs text-muted">Sponsors page link</label>
          <input id="fs-url" className={INPUT} placeholder="https://fest-site.com/sponsors" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
      </div>

      {festId === "new" && (
        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label htmlFor="fs-name" className="text-xs text-muted">Fest name</label>
            <input id="fs-name" className={INPUT} placeholder="Fest name" value={newFest.name} onChange={(e) => setNewFest({ ...newFest, name: e.target.value })} />
          </div>
          <div>
            <label htmlFor="fs-tier" className="text-xs text-muted">Tier</label>
            <select id="fs-tier" className={INPUT} value={newFest.tier} onChange={(e) => setNewFest({ ...newFest, tier: e.target.value })}>
              <option value="iit">IIT</option>
              <option value="iim">IIM</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label htmlFor="fs-city" className="text-xs text-muted">City</label>
            <input id="fs-city" className={INPUT} placeholder="City" value={newFest.city} onChange={(e) => setNewFest({ ...newFest, city: e.target.value })} />
          </div>
          <div>
            <label htmlFor="fs-start" className="text-xs text-muted">Starts on</label>
            <input id="fs-start" className={INPUT} type="date" value={newFest.startsOn} onChange={(e) => setNewFest({ ...newFest, startsOn: e.target.value })} />
          </div>
        </div>
      )}

      <button type="button" className={BTN} disabled={busy || !url.trim() || (festId === "new" && !newFest.name.trim())} onClick={() => find({})}>
        {busy ? "Reading..." : "Find sponsors"}
      </button>

      {preview?.needsRender && (
        <div className="space-y-2 rounded-[16px] border border-approx/40 bg-approx/10 p-4">
          <p className="flex items-start gap-2 text-sm text-approx">
            <span aria-hidden className="mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full bg-approx" />
            {preview.message}
          </p>
          <label htmlFor="fs-pasted" className="sr-only">Page text</label>
          <textarea id="fs-pasted" className={TEXTAREA} placeholder="Paste the page text here" value={pasted} onChange={(e) => setPasted(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={BTN2} disabled={busy || !pasted.trim()} onClick={() => find({ text: pasted })}>Read pasted text</button>
            <label className={`${BTN2} cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-accent`}>
              Upload a screenshot
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void onImage(e.target.files?.[0])} />
            </label>
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-muted">
            {rows.length} names found{preview?.dropped ? `, ${preview.dropped} dropped because they were not in the page text` : ""}.
            {preview?.source === "image" ? " Read from a screenshot: check each spelling." : ""}
          </p>
          <div className="max-h-72 space-y-1 overflow-y-auto rounded-[16px] border border-border p-2">
            {rows.map((r, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  aria-label={`Include ${r.name}`}
                  className="h-4 w-4 accent-[#2dd4bf]"
                  checked={r.pick}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, pick: e.target.checked } : x)))}
                />
                <input aria-label={`Name ${i + 1}`} className={`${INPUT} min-w-[12rem] flex-1`} value={r.name} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <span className="w-28 shrink-0 truncate text-xs text-muted">{r.tier ?? ""}</span>
                {label(r) && <span className={`${CHIP} border-border text-muted`}>{label(r)}</span>}
                {r.seenAtOtherFests > 0 && <span className={`${CHIP} border-accent/40 text-accent`}>At {r.seenAtOtherFests} other fest{r.seenAtOtherFests > 1 ? "s" : ""}</span>}
              </div>
            ))}
          </div>
          <button type="button" className={BTN} disabled={busy || !rows.some((r) => r.pick)} onClick={add}>
            Add {rows.filter((r) => r.pick).length} sponsors
          </button>
        </div>
      )}

      {msg && (
        <p role={msg.kind === "ok" ? "status" : "alert"} className={msg.kind === "ok" ? "text-sm text-success" : "text-sm text-danger"}>
          {msg.text}
        </p>
      )}
    </div>
  );
}