import { getServiceClient } from "../db/client";
import { HttpError } from "../db/errors";
import { toIstDate, todayIST } from "../domain/bizdays";
import { getEventInfo } from "../db/queries/events";
import { getPlanModel } from "../db/queries/plan";
import type { Ctx } from "../types";
import { seedPeerFests } from "./peerfests";
import { CLEAR_BY_EVENT, RESET_EVENT, isMissingError, numbersMatch, type Numbers, type ResetStep } from "./reset-plan";
import { seedSaarang } from "./saarang";

const HOLD_SECONDS = 180;
const COOLDOWN_SECONDS = 60;

async function acquireLock(): Promise<void> {
  const { data, error } = await getServiceClient().rpc("acquire_reset_lock", { p_hold: HOLD_SECONDS, p_cooldown: COOLDOWN_SECONDS });
  if (error) throw new Error(`reset lock: ${error.message}. Run migration 007 in the Supabase SQL editor.`);
  if (data === "busy") throw new HttpError(409, "Another reset is already running. Wait for it to finish.");
  if (data === "cooldown") throw new HttpError(429, `A reset finished less than ${COOLDOWN_SECONDS} seconds ago. Wait a minute and try again.`);
}

async function requireLock(): Promise<void> {
  const { data, error } = await getServiceClient().rpc("reset_lock_held");
  if (error) throw new Error(`reset lock: ${error.message}`);
  if (data !== true) throw new HttpError(409, "The reset session expired or was not started. Start the reset again.");
}

async function releaseLock(ok: boolean): Promise<void> {
  await getServiceClient().rpc("release_reset_lock", { p_ok: ok });
}

type ClearRow = { table: string; removed: number | null };

async function clearTables(): Promise<ClearRow[]> {
  const sb = getServiceClient();
  const out: ClearRow[] = [];
  for (const table of CLEAR_BY_EVENT) {
    const res = await sb.from(table).delete({ count: "exact" }).eq("event_id", RESET_EVENT);
    if (!res.error) out.push({ table, removed: res.count ?? 0 });
    else if (isMissingError(res.error)) out.push({ table, removed: null });
    else if (res.error.code === "23503") throw new Error(`${table}: other rows still point at it. Run migration 007 in the Supabase SQL editor. (${res.error.message})`);
    else throw new Error(`${table}: ${res.error.message}`);
  }
  return out;
}

async function verifyNumbers(): Promise<{ got: Numbers; matches: boolean; diffs: string[] }> {
  const info = await getEventInfo(RESET_EVENT);
  if (!info) throw new Error("The Saarang event is missing after the reseed.");
  const ctx: Ctx = {
    eventId: info.id,
    event: info,
    role: "head",
    memberId: null,
    isCloser: false,
    todayIst: info.as_of ? toIstDate(info.as_of) : todayIST(),
    isLocked: info.is_seed,
  };
  const p = (await getPlanModel(ctx)).projection;
  const got: Numbers = { floor: p.floor, baseCash: p.base.cashBeforeFest, stretchCash: p.stretch.cashBeforeFest, stretchSigned: p.stretch.signed };
  const check = numbersMatch(got);
  return { got, matches: check.ok, diffs: check.diffs };
}

/** Runs one step of the demo reset. The first step takes the lock, the last one releases it. */
export async function runResetStep(step: ResetStep): Promise<Record<string, unknown>> {
  const t0 = Date.now();
  if (step === "clear") await acquireLock();
  else await requireLock();
  try {
    let data: Record<string, unknown> = {};
    if (step === "clear") data = { cleared: await clearTables() };
    else if (step === "seed") {
      const r = await seedSaarang();
      data = { anchor: r.anchor, statusCounts: r.statusCounts };
    } else if (step === "peers") data = { ...(await seedPeerFests(RESET_EVENT, true)) };
    else {
      data = await verifyNumbers();
      await releaseLock(true);
    }
    return { step, ms: Date.now() - t0, ...data };
  } catch (error) {
    await releaseLock(false);
    throw error;
  }
}