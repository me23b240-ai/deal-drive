# Deal Drive: Saarang 2027 Sponsorship Growth Center

**Challenge B (Sponsorship Growth)** for IIT Madras's Saarang (6–10 Jan 2027), Chennai.

**Author:** Poras Vilas Wadhai · **Live app:** [https://deal-drive-two.vercel.app/](https://deal-drive-two.vercel.app/) · **Repo:** [https://github.com/me23b240-ai/deal-drive](https://github.com/me23b240-ai/deal-drive)

Deal Drive is a working command center for one goal: **maximise sponsorship cash collected before the fest** (planning window 30 Nov 2026 to 5 Jan 2027, 25 business days). It measures the funnel, diagnoses which bets work, supports scale/change/stop decisions, manages deals and tasks, and has an embedded AI copilot that answers from live data and proposes actions for confirmation.

## 1. The numbers

| | Signed | Cash before fest |

|---|---|---|

| Floor (nothing new closes) | ₹11,00,000 | ₹7,42,500 |

| Downside (generic B2B benchmark: warm lead-to-signed 3.6%) | ₹20,07,500 | ₹13,55,063 |

| **Base** | ₹22,07,500 | **₹14,90,063** |

| **Stretch** | ₹35,07,500 | **₹24,99,094** |

| Bundles fail (stretch with CampusFest's ₹93K average deal) | ₹32,06,060 | ₹22,84,318 |

| Upside (conditional: 85 warm leads) | ₹39,76,250 | ₹28,33,078 |

These figures are the output of `npm run verify:queries`. The stretch is ₹25.0L, not ₹28.3L, on purpose. ₹28.3L needs 60 new warm leads in five weeks, which is 2.7 times CampusFest's average pace. ₹25.0L needs 35, about CampusFest's best week. The upside appears only if peer-fest mining produces at least 25 extra qualified leads by 11 Dec.

## 2. How the model works

**Starting position (simulated):** ₹11.0L signed (4 deals, ₹1.1L in-kind), 14 open prospects worth ₹30.75L, and a queue of 67 companies (25 warm, 42 other).

**Funnel per segment:** leads × response rate × proposal rate × sign rate = new deals.

| Setting | Base | Stretch |

|---|---|---|

| Warm response / proposal / sign | 50% / 40% / 50% | 60% / 50% / 50% |

| Other response / proposal / sign | 25% / 4% / 50% | 25% / 8% / 50% |

| Open-prospect close rate | 25% | 40% |

| In-kind share | 10% | 5% |

| New leads | 25 warm + 42 other | 60 warm + 42 other |

| Average new deal | ₹1,25,000 | ₹1,25,000 |

| Pre-fest share of cash | 75% | 75% |

**Formulas**

- Signed = signed to date + open prospects × close rate + new deals × average deal
- Cash before fest = signed × (1 − in-kind) × pre-fest share
- Floor = signed to date × (1 − observed in-kind) × pre-fest share

**Worked base:** (11,00,000 + 30,75,000 × 0.25 + 2.71 × 1,25,000) × 0.90 × 0.75 = ₹14,90,063

**Worked stretch:** (11,00,000 + 30,75,000 × 0.40 + 9.42 × 1,25,000) × 0.95 × 0.75 = ₹24,99,094

**Break-even check:** the 14 open prospects alone would need about a 61% close rate to reach ₹20L cash. CampusFest's overall rate was 41%, so new warm leads are required.

**Pre-fest share:** 75% is a blend of the payment ladder (100% upfront by default, then 75/25, then 50/50 with head approval). Each +5 points of pre-fest share is worth about +₹1.0L in base and +₹1.7L in stretch.

**Gates (cumulative signed, pace 20/40/60/100% of the uplift, from CampusFest's closing curve):**

| Gate | Base | Stretch |

|---|---|---|

| 7 Dec | ₹13,21,500 | ₹15,81,500 |

| 14 Dec | ₹15,43,000 | ₹20,63,000 |

| 21 Dec | ₹17,64,500 | ₹25,44,500 |

## 3. What is fact, simulation or assumption

| Label | Meaning | Examples |

|---|---|---|

| FACT | From the provided CampusFest 2025 dataset or the Saarang brochure | Warm channels: 44 brands, 24 signed (55%). Cold-only: 0 of 136 signed (322 attempts, 7 opt-outs). Overall 24 of 58 opportunities signed (41%). Average deal ₹93K. In-kind 10.7%. |

| SIM | The simulated Saarang starting position | The 4 signed deals, 14 open prospects, 67-company queue, all "(demo)" companies |

| ASSUMPTION | My model settings | Every rate in the table above, the ₹1.25L average deal, the 75% pre-fest share |

The app labels each key number this way, and so does the copilot. Peer-fest sponsor rows seeded for the demo are flagged `is_simulated`. No real CRM data is used.

## 4. Five bets and the prioritization framework

**Score = cash impact (stretch, ₹L) × confidence × speed ÷ effort (person-weeks).** Speed is 1.0 if the first close lands within a week, 0.8 within two weeks, 0.6 beyond. Anything that cannot contribute before 21 Dec is out. Confidence and effort are my judgment.

| # | Bet | Impact (₹L cash) | Effort | Score |

|---|---|---|---|---|

| 1 | Deal desk + MoU in minutes: closing squad on the 14 open prospects, custom slab in 1 business day, MoU generated from the official template | 8.30 | 2.5 pw | 2.7 |

| 2 | Warm network engine: queued warm leads, "contact next year" replies, and sponsors mined from other fests' public sponsor pages | 4.24 | 3.5 pw | 0.58 |

| 3 | Offer design: UGC and creator bundles, customisable slabs, payment ladder, in-kind capped at 5%, one sponsor per category, early-bird 3% for 100% upfront by 10 Dec, post-event report | 3.35 | 2 pw | 0.54 |

| 4 | Referral and intro magnet: sponsor form, creator and partner referrals, named alumni/ACR/Dean/Director intro asks | 1.41 | 1.5 pw | 0.38 |

| 5 | Lead engine + capped cold test: Lemlist + n8n sourcing, personalised vs template emails | 0.26 | 2.5 pw | 0.01 |

Contributions reconcile: ₹7,42,500 floor + ₹17,56,594 from the bets = ₹24,99,094. The ₹17.6L is a no-overlap ceiling, so the base case is the haircut. Impact of bets 2 to 4 is attributed by lead share (45 network / 15 referral), and bet 3's packaging share is the average-deal uplift from ₹93K to ₹1.25L.

**Avoid:** mass cold email (0 sourced deals at CampusFest, and cold cycles run 8–16 weeks against our 5), mass Director/Dean mailing, agencies as a main lane (a 15% commission leaves 85% net), new CSR approvals (too slow), and cost-cutting barter deals (hotels, flights, production): real savings, but ₹0 toward cash, so they are tracked as "cost avoided", not as a bet.

## 5. How we know what's working

Each bet has a leading indicator and scale / change / stop rules stored as data `campaigns.scale_rule`, `change_rule`, `stop_rule`) and evaluated live into badges: SCALE, CHANGE, STOP, BEHIND, HOLD, TOO EARLY. Examples:

- Bet 1: scale at 5 of 14 negotiating by 11 Dec; change if a top-5 deal is idle over 3 business days; stop at idle over 10 days after 3 nudges.
- Bet 2: scale at 50% response and 40% to proposal after 20 outreaches; change at 30–50%; stop under 20% after 30.
- Bet 3: scale at 30% of proposals with a bundle and average at least ₹1.25L; stop if bundles are under 10% by 14 Dec.
- Bet 4: scale at 30% intro yield after 10 asks; stop under 10%.
- Bet 5: cold test stops after 40 outreaches if proposals are under 5% of responders and none signed. The experiment is labelled directional: it needs about 200 emails per arm to separate 10% from 20%.

If base is missed by 10% at a gate, hours move from bets 4 and 5 to bets 1 and 2. Missing at 21 Dec switches the team to closing only.

## 6. The product

**Head view:** overview and funnel, plan model with scenarios and a worked example, gate pace chart, initiatives with badges and rules, deal desk, approvals queue (50/50 terms, in-kind over 5%, price below catalog), lead intake (CSV, dedupe, assign one lead at a time), peer-fest board with timing before or after Saarang and a source scorecard, payments, inventory, team, end-of-day feed, benchmark (CampusFest), data lab, risks and settings.

**Coordinator view:** own queue, pipeline stepper (outreach to signed MoU), companies and deal desk, initial email and follow-up sequence (editable, never auto-sent), slab builder with cash or kind per line, MoU editor with Word download, peer-fest research, intro log, creator roster with Instagram DM drafts (opened and sent by the coordinator, never automated), tasks, weekly target strip and end-of-day report.

**Fest-link scraper:** paste a fest's sponsors link. The server reads the public page (public addresses only, robots.txt respected, 10-second and 1.5 MB limits), a model cleans the names, and any name not in the page text is dropped. You review a preview and save. Names already in the CRM are saved as duplicates. Pages built entirely with JavaScript return nothing, so the screen asks for pasted text or a screenshot, which the model reads, and those names are flagged "check spelling".

**MoU generator:** fills a Word template with brand, address, signatory, tag, deliverables and amount (written in words, Indian numbering). 100% upfront uses the template's payment sentence word for word. 75/25 and 50/50 produce a marked placeholder that must be approved by IITMSTACT before sending. The template in this repository has mock names, logos and signatures. Replace them with the real ones locally.

**Persistence:** all changes are written to Supabase and every dashboard reads from the database, so edits update the analytics. The CampusFest dataset is loaded as a locked, read-only event for the chatbot tests.

## 7. The AI copilot

A floating panel on every Head and Coordinator page, powered by Gemini with function calling.

- **Grounded:** answers come from tool results, not model memory. There are 33 tools for the head (funnel, plan, projection, gates, deal desk, payments, bets, lead pool, peer fests, approvals, MoU status, cash vs kind, checklists, intro log, creators, CampusFest history and more). Coordinators get a subset that is limited to their own rows.
- **Calculations:** a `calculate` tool does all arithmetic. The model is told never to compute by itself.
- **Numeral check:** after each answer, every number of two or more digits must appear in a tool result or in the conversation. If not, the model is sent back once to fix it, and any remaining unverified figure is printed in a warning. This is a heuristic, not proof.
- **What-if:** `run_projection` re-runs the plan model with overrides (pre-fest share, close rate, in-kind, leads, average deal) and returns current vs scenario. Nothing is saved.
- **Honest about gaps:** `get_data_limitations` lists what the data cannot answer (for example, CampusFest has no spend per channel), and the model is told to say so rather than guess.
- **Insight to action:** it can propose a task, a follow-up date or a nudge. Each becomes a pending row in `ai_actions` that the user confirms or rejects. Only confirming runs the real function, once (the proposal is claimed first, so a double click cannot run it twice).
- **Other safeguards:** a per-minute rate limit, a 30-second limit per model call, a 55-second limit per question, and a fallback model if the first is overloaded. Email openings are limited to 90 words, one paragraph, no links, and numbers only from supplied facts. Instagram DM drafts are under 70 words, built from the roster row only.



## 8. Research notes (directional)

The evidence is general B2B and Indian marketing data, mostly from vendor blogs, not fest-specific.

- Referral leads close faster and at higher rates than cold leads (one benchmark: about 26% vs 9% once a sales conversation starts; referral deals in 2–4 weeks, cold in 8–16). Sources: [salesgravy.com](http://salesgravy.com), [prospeo.io](http://prospeo.io). Our window is 5 weeks, so cold outreach cannot close in time.
- That benchmark's generic warm yield (3.6% from raw lead) is used as the **Downside** scenario. Our warm yield (10% base, 15% stretch) is below CampusFest's own 55%.
- Sponsorship guides recommend early-bird incentives, limited sponsors per category and clear deadlines ([guidebook.com](http://guidebook.com)). Sponsors most often decline to renew because of undocumented ROI and thin post-event reporting ([eventmobi.com](http://eventmobi.com)), so the MoU includes a post-event report line.
- Creator and experiential content are growing parts of brand budgets, but brands increasingly want measurable reporting, so UGC bundles are sold with reporting attached.



## 9. Setup

**Needs:** Node.js 20+, a Supabase project, a Gemini API key.

```bash

npm install

```

Create `.env.local` (see `.env.example` if present):

```

NEXT_PUBLIC_SUPABASE_URL=...

SUPABASE_SERVICE_ROLE_KEY=...

GEMINI_API_KEY=...

GEMINI_MODEL=gemini-3.5-flash

GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite

```

Models are retired often. List what your key can use with `npx tsx scripts/list-models.ts` and time them with `npx tsx scripts/ping-model.ts <name>`.

**Database:** run every SQL file in `supabase/migrations/` in filename order in the Supabase SQL editor. Then run the seeds:

```bash

npm run seed:campusfest     # locked historical dataset for the chatbot tests

npm run seed:saarang        # simulated Saarang starting position

npm run seed:peerfests      # 12 peer fests and 30 simulated sponsors

npm run dev

```

Open `http://localhost:3000`, then use the Head / Coordinator switch at the top.

**Deploy:** set the same environment variables in Vercel and redeploy. The CampusFest reset needs the dataset file included in the build (see Limitations).

**Check everything:**

```bash

npm run typecheck

npm test                  # 199 unit tests at the last run

npm run verify:queries    # prints the final numbers; ends with "0 FAIL"

npm run test:chat         # needs npm run dev running; asks the copilot a set of questions

```



## 10. Tools used, and what was reused, modified and verified

- **Stack:** Next.js (App Router, Turbopack), React, TypeScript (strict), Tailwind, Supabase (Postgres), Gemini via `@google/genai`, Vercel, Vitest, Recharts, Zod, Papaparse, ExcelJS, Docxtemplater and PizZip (Word), Cheerio (HTML reading), Lucide icons.
- **Built with AI assistance:** Claude (strategy, model, code generation across Head, Coordinator and Copilot work), with Gemini inside the product. Every number on the slides was re-derived against the verify scripts.
- **Reused:** the IITM MoU template (modified: real names, logos and signatures replaced with mock placeholders; fields turned into tags; payment sentence made conditional).
- **Verified:** unit tests, `verify:queries` and `verify:crm` against the database, hand re-derivations (for example, the break-even was corrected from 50% to 61%), and the copilot's three core behaviours checked in the browser (grounded what-if, honest refusal, confirm-to-act).



## 11. Known limitations

1. **Simulated starting data.** The Saarang position is SIM. CampusFest cold at 0 does not prove cold never works.
2. **Estimates.** Confidence and effort scores, conversion rates and the pacing curve are judgment, and the confidence band comes from ranges I chose. The 86 in-flight follow-ups and any package-level upsell are excluded.
3. **Small samples.** The cold test is directional only. Source scorecards show "insufficient data" under 20.
4. **Peer-fest data.** Fest names and dates were written from memory and need checking. Seeded sponsors are SIM. The scraper cannot read JavaScript-only pages, and screenshot reading can misspell names, so every name is reviewed before saving. It was tested on a copy of one fest page and typechecked, and has not been checked on every site.
5. **Payment terms.** 75/25 and 50/50 MoU clauses are placeholders until IITMSTACT approves wording. Overdue-payment alerts are off because the model uses pre-fest and post-fest phases, not due dates.
6. **Demo access.** The Head / Coordinator switch is a cookie, not real authentication. There is no user login.
7. **Copilot.** The numeral check is a heuristic. It was tested on a handful of questions, not exhaustively. Model availability changes, so the fallback model matters.
8. Exclusive sectors are saved and warned about in the slab builder but not used in calculations. The 50/50 approval route was checked in tests, not exhaustively in the browser." Check the first part is true before you keep it.
9. **Not claimed:** no real CRM data, no live integrations. Lemlist and n8n are shown as a documented workflow whose output is imported as a CSV.

