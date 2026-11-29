export const RESET_EVENT = "saarang-2027";
export const RESET_STEPS = ["clear", "seed", "peers", "verify"] as const;
export type ResetStep = (typeof RESET_STEPS)[number];

export const STEP_LABELS: Record<ResetStep, string> = {
  clear: "Clearing added leads, intros, creators and AI actions",
  seed: "Re-seeding the Saarang event",
  peers: "Re-seeding peer fests and the approval examples",
  verify: "Checking the plan numbers",
};

export type Numbers = { floor: number; baseCash: number; stretchCash: number; stretchSigned: number };

export const EXPECTED: Numbers = { floor: 742_500, baseCash: 1_490_063, stretchCash: 2_499_094, stretchSigned: 3_507_500 };

const LABELS: Record<keyof Numbers, string> = { floor: "floor cash", baseCash: "base cash", stretchCash: "stretch cash", stretchSigned: "stretch signed" };

export function numbersMatch(got: Numbers): { ok: boolean; diffs: string[] } {
  const diffs = (Object.keys(EXPECTED) as (keyof Numbers)[])
    .filter((k) => got[k] !== EXPECTED[k])
    .map((k) => `${LABELS[k]} is ${got[k]}, expected ${EXPECTED[k]}`);
  return { ok: diffs.length === 0, diffs };
}

/** Tables with an event_id column that the seed does not rebuild. Anything else goes by cascade. */
export const CLEAR_BY_EVENT = ["lead_candidates", "intros", "creators", "import_batches", "ai_actions", "peer_fests"] as const;

export function isMissingError(e: { code?: string | null; message?: string | null }): boolean {
  if (["42P01", "42703", "PGRST204", "PGRST205"].includes(e.code ?? "")) return true;
  return /does not exist|could not find/i.test(e.message ?? "");
}

export const resetEnabled = (env: Record<string, string | undefined>): boolean => env.ALLOW_DEMO_RESET === "true";
export const confirmOk = (text: string): boolean => text === "RESET";

export const RESETS_LIST = [
  "Companies, contacts, activities, email drafts and status history",
  "Deals, deal items, checklists, MoUs, payments and deal history",
  "Tasks, EOD reports, weekly targets, team targets, stale rules and gates",
  "Leads, intros, creators, import batches and AI actions",
  "Peer fests and their sponsors, including any you added",
  "Settings and initiative budgets, back to the seeded values",
];

export const KEEPS_LIST = [
  "The locked CampusFest dataset and its working copy",
  "Database migrations and environment settings",
  "Chat history",
];