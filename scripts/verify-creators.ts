import { config } from "dotenv";
import type { Ctx } from "../lib/types";

config({ path: ".env.local" });

const EVENT = "saarang-2027";
let fails = 0;
function check(label: string, ok: boolean, detail = ""): void {
  if (!ok) fails += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? " " + detail : ""}`);
}

async function main(): Promise<void> {
  const { getEventInfo } = await import("../lib/db/queries/events");
  const { listTeam, coordinatorsOf } = await import("../lib/db/queries/team");
  const { listCreators, getCreatorCounts } = await import("../lib/db/queries/crm-creators");
  const { generateDm } = await import("../lib/ai/dm");
  const { creatorFacts } = await import("../lib/domain/creators");
  const { toIstDate, todayIST } = await import("../lib/domain/bizdays");

  const info = await getEventInfo(EVENT);
  if (!info) {
    console.log("FAIL no saarang-2027 event");
    process.exit(1);
  }
  const m = coordinatorsOf(await listTeam(EVENT)).find((x) => !x.is_closer);
  if (!m) {
    console.log("FAIL no regular coordinator");
    process.exit(1);
  }
  const ctx: Ctx = {
    eventId: info.id, event: info, role: "coordinator", memberId: m.id, isCloser: m.is_closer,
    todayIst: info.as_of ? toIstDate(info.as_of) : todayIST(), isLocked: info.is_seed,
  };
  const r = await listCreators(ctx);
  check("creator roster loads", r.error === null, r.error ?? `${r.rows.length} creators`);
  const c = await getCreatorCounts(ctx);
  console.log(`INFO event-wide: to DM ${c.toDm}, DM sent ${c.dmSent}, replied ${c.replied}, confirmed ${c.confirmed}, declined ${c.declined}`);

  if (process.env.GEMINI_API_KEY) {
    const d = await generateDm({ handle: "foodie_amy", name: "Amy", niche: "Food", eventName: "Saarang", senderName: "Asha", facts: creatorFacts({ handle: "foodie_amy", name: "Amy", niche: "Food", followers: 12_000, city: "Chennai" }) });
    check("Gemini produced a guarded DM", d.usedAi, d.warning ?? "");
    console.log(`INFO DM: ${d.dm}`);
  } else console.log("INFO GEMINI_API_KEY not set: the DM generator will use the generic DM");
  console.log(`\nSummary: ${fails} FAIL`);
  process.exit(fails > 0 ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});