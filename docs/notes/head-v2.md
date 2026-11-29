# STATE NOTE: head v2 (supersedes the model and bet sections of head-a.md and head-b.md)

## Verified (terminal)
typecheck clean, 204 tests, verify:queries 0 FAIL.
Floor 7,42,500; base cash 14,90,063; stretch cash 24,99,094 (signed 35,07,500); upside cash 28,33,078.
bet-5 shows STOP on the seeded data (100 outreached, 2 of 70 reached proposal, 0 signed).

## Delivered
- Model: 60 total warm leads, 45/15 warm split, baseline average deal 93,000, gates 20/40/60 of uplift, attribution across five bets (lib/model/attribution.ts, projection.ts, gates.ts, scenarios.ts).
- Use observed rates: lib/model/observed.ts. When the Settings toggle is on, a segment (warm or other) with at least 20 outreached uses its observed response, proposal and sign rates in base and stretch. Other segments keep the assumption. The Plan tab lists which one was used and why. A rate with no denominator keeps its assumption.
- Bets and rules: lib/seed/constants/saarang-bets.ts. bet-5 stop_rule is the cold test (outreached >= 40, proposal_rate < 0.05, signed_deals = 0). The engine check (today >= 2026-12-04, qualified_candidates < 20) is bet-5 change_rule.
- Metrics: lib/model/metrics-v2.ts. bet-4 reads the intros table.
- Decisions: lib/domain/decisions.ts (MoU unsigned, terms pending, peer-fest research, upside trigger). The Bet 3 creators decision comes from creatorDecision in the coordinator code.
- Screens: Lead intake (/head/leads), Peer fests (/head/peer-fests, with the Add sponsors from a link dialog around FestScraper), Approvals (/head/approvals), Plan scenarios and early-bird form, source scorecard under Initiatives, creators confirmed chip on the Bet 3 card.
- Demo reset: button beside the Head/Coordinator switch (components/shell/ResetDemoButton.tsx), route app/api/reset/saarang/route.ts, logic lib/seed/reset-demo.ts and reset-plan.ts. Four steps (clear, seed, peers, verify), typed RESET confirmation, one reset at a time with a 60 second cooldown, Saarang event only. Needs ALLOW_DEMO_RESET=true and migration 007.
- Chat golden tests: scripts/test-chat.ts expects floor 7.4L, base 14.9L, stretch 25.0L, stretch signed 35.1L and a gap of 35 warm leads.
- Vercel: next.config.ts outputFileTracingIncludes for /api/campusfest/reset, path ./data/Sponsor*Dataset.xlsx.
- Migrations: 004a, 004b, 005 (assign_lead), 006 (ai_actions cascade), 007 (reset lock, and set-null or cascade for intros, creators, ai_actions, deal_checklist_items, peer_sponsors).
- Seeds: npm run seed:saarang, then npm run seed:peerfests (add -- --flag-approvals for approval demo rows). Order matters.

## Not yet verified
1. npm run test:chat (needs npm run dev and the Gemini key).
2. Use observed rates in the browser: tick the box in Settings, save, check Plan.
3. Demo reset: migration 007 run, one reset locally, then one on Vercel. Note how long the seed step takes against the 60 second limit.
4. data/Sponsor Dataset.xlsx must be committed to git, or the Vercel reset cannot read it.
5. creatorDecision firing on or after 2026-12-04 with 0 confirmed creators (today is before that date).

## Known gaps
1. Exclusive sectors are saved but no calculation uses them.
2. Nothing sets 50/50 terms on a real deal yet; requestApproval (head-a-approvals.ts) is ready for a coordinator screen to call.
3. The demo reset removes peer fests and sponsors you added by hand, including non-simulated ones. It also resets settings and initiative budgets, and team members get new IDs. Chat history is kept.
4. chat_sessions.member_id has a no-action foreign key to team_members. If a reset fails on it, add on delete set null.
5. With Use observed rates on, stretch also uses the observed rates, so stretch differs from base only by leads, close rate and in-kind.

## ENV
ALLOW_DEMO_RESET=true enables the reset button. Set it to false and redeploy once the evaluators have finished.