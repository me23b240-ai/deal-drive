"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatInr } from "@/lib/domain/money";
import { KEEPS_LIST, RESETS_LIST, RESET_STEPS, STEP_LABELS, confirmOk, type Numbers, type ResetStep } from "@/lib/seed/reset-plan";

type StepJson = { ok: boolean; error?: string; data?: { ms?: number; matches?: boolean; diffs?: string[]; got?: Numbers } };
type Verify = { matches: boolean; diffs: string[]; got: Numbers };

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";
const BTN = `min-h-11 rounded-[16px] border border-border px-4 text-sm hover:bg-border/40 disabled:opacity-50 ${FOCUS}`;
const BTN_DANGER = `min-h-11 rounded-[16px] bg-danger px-4 text-sm font-medium text-background disabled:opacity-50 focus-visible:outline-offset-2 ${FOCUS}`;

export function ResetDemoButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [running, setRunning] = useState(false);
  const [stepIdx, setStepIdx] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [timings, setTimings] = useState<{ step: ResetStep; ms: number }[]>([]);
  const [verify, setVerify] = useState<Verify | null>(null);
  const [done, setDone] = useState(false);

  function close() {
    if (running) return;
    setOpen(false);
    setText("");
    setError(null);
    setVerify(null);
    setTimings([]);
    setDone(false);
    setStepIdx(-1);
  }

  async function run() {
    setError(null);
    setVerify(null);
    setTimings([]);
    setDone(false);
    setRunning(true);
    const times: { step: ResetStep; ms: number }[] = [];
    for (let i = 0; i < RESET_STEPS.length; i++) {
      const step = RESET_STEPS[i] as ResetStep;
      setStepIdx(i);
      let json: StepJson | null = null;
      try {
        const res = await fetch("/api/reset/saarang", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step, confirm: text }) });
        json = (await res.json()) as StepJson;
      } catch {
        json = null;
      }
      if (!json || !json.ok) {
        setError(json?.error ?? `The server stopped during "${STEP_LABELS[step]}". On Vercel this usually means the function time limit. Wait 3 minutes and try again.`);
        setRunning(false);
        return;
      }
      times.push({ step, ms: json.data?.ms ?? 0 });
      setTimings([...times]);
      if (step === "verify" && json.data?.got) setVerify({ matches: Boolean(json.data.matches), diffs: json.data.diffs ?? [], got: json.data.got });
    }
    setRunning(false);
    setDone(true);
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`min-h-11 rounded-full border border-danger/40 px-4 text-sm text-danger hover:bg-danger/10 ${FOCUS}`}>
        Reset demo data
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-background/80 p-4 sm:p-8" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reset demo data"
            onKeyDown={(e) => { if (e.key === "Escape") close(); }}
            className="w-full max-w-xl space-y-4 rounded-[16px] border border-border bg-card p-5 text-foreground"
          >
            <h2 className="text-base font-semibold">Reset demo data</h2>
            <p className="text-sm text-muted">This puts the Saarang 2027 demo back to its seeded starting state. Everything added or changed since is lost.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-danger">Resets</p>
                <ul className="mt-1 list-inside list-disc space-y-1 text-xs text-muted">{RESETS_LIST.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-success">Not touched</p>
                <ul className="mt-1 list-inside list-disc space-y-1 text-xs text-muted">{KEEPS_LIST.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            </div>

            {!done ? (
              <div>
                <label htmlFor="reset-confirm" className="text-xs text-muted">Type RESET to confirm</label>
                <input
                  id="reset-confirm"
                  autoFocus
                  autoComplete="off"
                  value={text}
                  disabled={running}
                  onChange={(e) => setText(e.target.value)}
                  className={`mt-1 h-10 w-full rounded-lg border border-border bg-background px-2 text-sm disabled:opacity-50 ${FOCUS}`}
                />
              </div>
            ) : null}

            {stepIdx >= 0 ? (
              <ol className="space-y-1 text-sm" aria-label="Reset progress">
                {RESET_STEPS.map((s, i) => {
                  const t = timings.find((x) => x.step === s);
                  const state = t ? "done" : running && i === stepIdx ? "running" : "waiting";
                  return (
                    <li key={s} className="flex items-center gap-2">
                      <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${state === "done" ? "bg-success" : state === "running" ? "bg-approx" : "bg-muted"}`} />
                      <span className={state === "waiting" ? "text-muted" : ""}>{STEP_LABELS[s]}</span>
                      <span className="ml-auto text-xs text-muted tabular-nums">{t ? `${(t.ms / 1000).toFixed(1)} s` : state}</span>
                    </li>
                  );
                })}
              </ol>
            ) : null}

            {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
            {done && verify ? (
              verify.matches ? (
                <p role="status" className="text-sm text-success tabular-nums">
                  Reset complete. Floor {formatInr(verify.got.floor)}, base cash {formatInr(verify.got.baseCash)}, stretch cash {formatInr(verify.got.stretchCash)} all match the plan.
                </p>
              ) : (
                <p role="alert" className="text-sm text-danger">Reset finished but the numbers differ: {verify.diffs.join("; ")}.</p>
              )
            ) : null}

            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={BTN} disabled={running} onClick={close}>{done ? "Close" : "Cancel"}</button>
              {!done ? (
                <button type="button" className={BTN_DANGER} disabled={running || !confirmOk(text)} onClick={() => void run()}>
                  {running ? "Resetting..." : "Reset demo data"}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}