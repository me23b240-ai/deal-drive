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
  const { listCompanies } = await import("../lib/db/queries/crm-companies");
  const { previewImport } = await import("../lib/db/queries/crm-import");
  const { toIstDate, todayIST } = await import("../lib/domain/bizdays");

  const info = await getEventInfo(EVENT);
  if (!info) {
    console.log("FAIL no saarang-2027 event");
    process.exit(1);
  }
  const me = coordinatorsOf(await listTeam(EVENT)).find((m) => !m.is_closer);
  if (!me) {
    console.log("FAIL no regular coordinator");
    process.exit(1);
  }
  const ctx: Ctx = {
    eventId: info.id, event: info, role: "coordinator", memberId: me.id, isCloser: me.is_closer,
    todayIst: info.as_of ? toIstDate(info.as_of) : todayIST(), isLocked: info.is_seed,
  };
  const existing = (await listCompanies(ctx, { pageSize: 1 })).rows[0];
  if (!existing) {
    console.log("FAIL no existing company to test duplicates against");
    process.exit(1);
  }
  const csv = ["Company,Contact Name,Email,Status", `${existing.name} Pvt Ltd,A,a@x.com,`, "Zzz Brand New Test Co,B,,", "Another Fresh Co,C,c@x.com,weird"].join("\n");
  const res = await previewImport(ctx, { name: "test.csv", buffer: Buffer.from(csv) }, { channel: null, sector: null });
  const [dup, fresh, bad] = res.rows;
  check("an existing company is caught as a duplicate", !!dup && dup.issues.some((i) => i.level === "error" && /Already/.test(i.text)), dup?.issues[0]?.text);
  check("a new company is allowed, with a missing-email warning", !!fresh && !fresh.issues.some((i) => i.level === "error") && fresh.issues.some((i) => /email/i.test(i.text)));
  check("an unknown status is flagged, not guessed", !!bad && bad.issues.some((i) => i.level === "error" && /status/i.test(i.text)));
  console.log("INFO preview only: nothing was written to the database");
  console.log(`\nSummary: ${fails} FAIL`);
  process.exit(fails > 0 ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});