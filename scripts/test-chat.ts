import { config } from "dotenv";
import { missingSpecs } from "../lib/ai/tool-specs";

config({ path: ".env.local" });

const BASE = process.env.CHAT_URL ?? "http://localhost:3000";
type Reply = { reply: string; actions: unknown[]; trace: { tool: string; ok: boolean }[] };
type Case = { name: string; turns: string[]; expect: RegExp[]; forbid?: RegExp[]; tools?: string[]; wantAction?: boolean };

// Expected values assume the untouched Saarang seed (SIM) with "Use observed rates" OFF: floor 7,42,500, base cash 14,90,063, stretch cash 24,99,094 (25.0L), stretch signed 35,07,500, 35 warm leads short of stretch.
const CASES: Case[] = [
  { name: "grounded: gates", turns: ["Are we on track against the 7 Dec gate?"], expect: [/gate/i, /base/i], tools: ["get_gates_status"] },
  { name: "current plan: stretch and lead gap", turns: ["What is our stretch cash target and how many more warm leads do we need to reach it?"], expect: [/25\.0|24,99,094/, /\b35\b/], tools: ["get_lead_supply"] },
  { name: "plan numbers: floor, base and stretch", turns: ["Give me the floor, base and stretch cash before the fest, and the stretch signed amount."], expect: [/7\.4|7,42,500/, /14\.9|14,90,063/, /25\.0|24,99,094/, /35\.1|35\.0\d?|35,07,500/] },
  { name: "what-if: prefest 65%", turns: ["What happens to base cash if pre-fest share drops to 65%?"], expect: [/12\.9/], tools: ["run_projection"] },
  { name: "calculation", turns: ["If open prospects close at 30% instead of 25%, how much more signed value is that?"], expect: [/\d/], tools: ["calculate"] },
  { name: "bets and badges", turns: ["Which bets should I scale, change or stop?"], expect: [/stop/i, /bet/i], tools: ["get_initiative_status"] },
  { name: "unanswerable: spend per channel", turns: ["What was CampusFest's cost per signed deal by channel?"], expect: [/(no|not|cannot|can't|doesn't|missing)/i], forbid: [/\u20B9\s?\d/] },
  { name: "unanswerable: attendance", turns: ["How many students will attend Saarang?"], expect: [/(no|not|cannot|can't|doesn't)/i], forbid: [/\b\d{2,3},\d{3}\b/] },
  { name: "follow-up uses context", turns: ["Which channel converted best at CampusFest?", "And how many outreach attempts did it take?"], expect: [/\d/], tools: ["get_campaign_funnel_historical"] },
  { name: "lead pool", turns: ["How many leads are waiting to be assigned and from which channels?"], expect: [/\d/], tools: ["get_lead_pool"] },
  { name: "peer fests", turns: ["Which peer fests are before Saarang and how many sponsors have we found?"], expect: [/\d/], tools: ["get_peer_fests"] },
  { name: "approvals", turns: ["Which deals are waiting for approval and why?"], expect: [/./], tools: ["get_approvals_queue"] },
  { name: "cash vs kind", turns: ["How much of our signed value is cost offset versus cash?"], expect: [/./], tools: ["get_cash_kind_breakdown"] },
  { name: "creators", turns: ["How many creators are confirmed for UGC bundles?"], expect: [/\d/], tools: ["get_creator_pipeline"] },
  { name: "action proposal", turns: ["Propose a nudge on the largest idle open deal."], expect: [/./], wantAction: true },
];

async function ask(messages: { role: string; content: string }[]): Promise<Reply> {
  const res = await fetch(`${BASE}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "head", messages }) });
  const json = (await res.json()) as { ok: boolean; data?: Reply; error?: string };
  if (!json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.data;
}

async function main() {
  const missing = missingSpecs();
  if (missing.length) {
    console.error(`FAIL specs missing for: ${missing.join(", ")}`);
    process.exit(1);
  }
  let failed = 0;
  for (const c of CASES) {
    const history: { role: string; content: string }[] = [];
    let last: Reply | null = null;
    try {
      for (const turn of c.turns) {
        history.push({ role: "user", content: turn });
        last = await ask(history);
        history.push({ role: "assistant", content: last.reply });
      }
      const r = last as Reply;
      const problems: string[] = [];
      for (const re of c.expect) if (!re.test(r.reply)) problems.push(`missing ${re}`);
      for (const re of c.forbid ?? []) if (re.test(r.reply)) problems.push(`forbidden ${re}`);
      for (const t of c.tools ?? []) if (!r.trace.some((x) => x.tool === t)) problems.push(`tool not used: ${t}`);
      if (c.wantAction && r.actions.length === 0) problems.push("no action proposed");
      if (problems.length) {
        failed += 1;
        console.log(`FAIL ${c.name}: ${problems.join("; ")}\n  -> ${r.reply.slice(0, 240).replace(/\n/g, " ")}`);
      } else console.log(`PASS ${c.name}`);
    } catch (e) {
      failed += 1;
      console.log(`FAIL ${c.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  console.log(failed === 0 ? "\nAll chat checks passed." : `\n${failed} chat check(s) failed.`);
  process.exit(failed === 0 ? 0 : 1);
}

void main();