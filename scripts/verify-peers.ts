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
  const { listFests } = await import("../lib/db/queries/crm-peers");
  const { getIntros } = await import("../lib/db/queries/crm-intros");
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
  const f = await listFests(ctx);
  check("peer fests load", f.error === null, f.error ?? `${f.fests.length} fests, ${f.fests.filter((x) => x.mine).length} mine, ${f.fests.filter((x) => !x.researcherName).length} unclaimed`);
  const i = await getIntros(ctx);
  check("intro log loads", i.error === null, i.error ?? `${i.rows.length} asks`);
  console.log(`\nSummary: ${fails} FAIL`);
  process.exit(fails > 0 ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});