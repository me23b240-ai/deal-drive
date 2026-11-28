# STATE NOTE: head v2 (supersedes the model and bet sections of head-a.md and head-b.md)

## Verified
typecheck clean, 189 tests, verify:queries 0 FAIL. Floor 7,42,500; base cash 14,90,063; stretch cash 24,99,094 (signed 35,07,500); upside cash 28,33,078.

## Delivered
- Model: 60 total warm leads, 45/15 warm split, baseline average deal 93,000, gates 20/40/60 of uplift, attribution across five new bets (lib/model/attribution.ts, projection.ts, gates.ts, scenarios.ts).
- Bets and rules: lib/seed/constants/saarang-bets.ts; new metrics in lib/model/metrics-v2.ts; bet-4 reads the intros table.
- Decisions: MoU unsigned, terms pending, peer-fest research, upside trigger (lib/domain/decisions.ts, head-a-signals.ts).
- Screens: Lead intake (/head/leads), Peer fests (/head/peer-fests, with the scraper dialog), Approvals (/head/approvals), Plan scenarios and early-bird form, source scorecard under Initiatives.
- Migrations: 004a, 004b, 005 (assign_lead), 006 (ai_actions cascade).
- Seeds: npm run seed:saarang, then npm run seed:peerfests (add -- --flag-approvals for approval demo rows). Order matters.

## Known gaps
1. Settings "Use observed rates" is stored but not read by the Plan tab.
2. Exclusive sectors are saved but no calculation uses them.
3. bet-5 has two stop conditions but one stop slot: the cold-test stop is in change_rule, so it shows CHANGE.
4. CampusFest reset reads data/Sponsor Dataset.xlsx from disk; Vercel needs outputFileTracingIncludes for it.
5. Nothing sets 50/50 terms on a real deal yet; requestApproval (head-a-approvals.ts) is ready for a coordinator screen.
6. Chat golden tests still expect stretch 28.3L and a 60-lead gap; plan is now 25.0L and 35.