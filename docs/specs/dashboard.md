# Dashboard

Part of the Accountable spec; the index is in `docs/spec.md`. The landing page: sales figures, charts, follow-ups and recent activity.

See also: `deals.md` for stages, probability and late deals; `activities.md` (R54) for follow-ups; `design.md` (§5.4) for charts.

## 2. Requirements

### Dashboard

- **R60** Figures, all computed by the backend from current data, with "today" as the date in the team's time zone (§1, Settings). "The last 12 months" always means 12 whole calendar months, from the first day of the month 11 months ago to the last day of the current month, so a deal closed later this month counts in every figure.
  - **Open pipeline**: total value of open deals, and their count.
  - **Expected revenue**: sum of value × probability of open deals.
  - **Won this month**: revenue of deals won with close date in the current month, compared with last month.
  - **Win rate**: won ÷ (won + lost) by count, for deals closed in the last 12 months.
- **R61** Line chart: revenue won per month for the last 12 months, including the current month, with zero for empty months.
- **R62** Bar chart: deals won and deals lost per month for the same 12 months.
- **R63** Pipeline visual: a funnel with one band per open stage plus Won. Each band shows how much value reaches that stage: the value of deals now at that stage or any later stage, counting open deals and deals won in the last 12 months. Lost deals aren't counted. Each band also shows the deal count.
- **R64** A stage breakdown: for each open stage, the count, total value and expected revenue.
- **R65** Follow-ups: two lists, **Overdue** (follow-up date before today) and **Coming up** (today to 7 days ahead), not done, soonest first. Each shows the type, description, linked contact/deal (as links) and due date, with a checkbox to mark it done. One ticked there stays on the list, crossed out, until the page is left, so it can be unticked.
- **R66** Recent activity: the 10 latest timeline entries of any kind, with who added each one and links to their records.
- **R67** The dashboard reflects changes as soon as they're made (a deal won, a follow-up added or done).

## 4. API

### Dashboard
- `GET /api/dashboard` — everything in R60–R66 in one response: `kpis`, `monthly` (12 months of `{month, revenue_won, won_count, lost_count}`), `funnel`, `stages`, `overdue`, `upcoming`, `recent`

## 5.5 Screens

**Dashboard** (approved mockup: "Accountable mockup B", the Midnight rail with the pipeline strip first)
- Header: "Dashboard · Dec 2026" (the month and year in regular weight, muted), with "Find a contact" (Midnight button) and "Add deal" (Sea Green button) on the right.
- **Pipeline strip** first, under a "Pipeline" heading with a Raspberry "6 late" badge when deals are late and an "Open the board →" link. Six cards in a row, one per stage, in stage order: the stage badge and deal count; the total value in JetBrains Mono; expected revenue for open stages, "Last 12 months" for Won and Lost; then the first three deals as chips (name and value, or "Late" in Raspberry). Won and Lost cards are slightly translucent so the open stages lead. A card opens the board. This also covers the stage breakdown (R64).
- **Figures and revenue** in one wide panel: four KPI figures across the top (Open pipeline, Expected revenue, Won this month with its change on last month, Win rate), each with an uppercase 12 px label, a 36 px JetBrains Mono figure and a supporting line. Below them, the **Revenue won** line chart for 12 months (Cerulean line with a soft area beneath, dots with a tooltip, the 12-month total at the top right).
- Two columns below, 3:2:
  - Left: **Follow-ups** with a Raspberry "N overdue" badge and an "N this week" badge, as cards in two columns (overdue on the Raspberry tint `--alert-tint`, due today on the Marigold tint `--secondary-tint`, the rest on the page background), each with a done checkbox, the description, its linked deal and contact, and "3d late", "Today" or a date. Under it, **Recent activity**: the latest entries with a small dot in the type's color, the time, who added it and links.
  - Right: **Pipeline funnel** (R63): bands narrowing from New to Won in stage colors, each labelled with stage and value, with a line saying it counts open deals plus deals won in the last 12 months. Under it, **Deals won and lost**: one column per month, won as Sea Green bars above a baseline and lost as bars in the Lost color (`--lost`) below it.
- Every element links through: a strip card or funnel band goes to the board, a follow-up to its contact or deal.
