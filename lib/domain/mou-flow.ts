import { addDays } from "./bizdays";
import { PRE_FEST_DUE_DAYS_BEFORE_START } from "./payments";

export type ItemRow = { category: string | null; priceInr: number; paidIn: string };

/** Totals for a deal's slab lines: cash, in-kind goodies and cost avoided are kept as three separate numbers. */
export function dealTotals(rows: ItemRow[]): { count: number; totalInr: number; cashInr: number; inKindInr: number; costAvoidedInr: number; discountInr: number } {
  const discountInr = rows.filter((r) => r.category === "Discount").reduce((s, r) => s + r.priceInr, 0);
  const real = rows.filter((r) => r.category !== "Discount");
  const gross = real.reduce((s, r) => s + r.priceInr, 0);
  const totalInr = Math.max(0, gross - discountInr);
  const inKindInr = real.filter((r) => r.paidIn === "kind_goodies").reduce((s, r) => s + r.priceInr, 0);
  const costAvoidedInr = real.filter((r) => r.paidIn === "kind_cost_offset").reduce((s, r) => s + r.priceInr, 0);
  return { count: real.length, totalInr, cashInr: Math.max(0, totalInr - inKindInr - costAvoidedInr), inKindInr, costAvoidedInr, discountInr };
}

/** The proforma's pre-fest due date: a week before the fest, but never before the MoU date. */
export function defaultProformaDue(eventStart: string, mouDate: string): string {
  const due = addDays(eventStart, -PRE_FEST_DUE_DAYS_BEFORE_START);
  return due < mouDate ? mouDate : due;
}