# Spec: Accountable

This spec describes the whole of Accountable as it stands today: what it does, how it's built and how it looks. It is the source of truth for the product. Each change to the product updates this spec as part of the change, so the spec always describes the product as it will be once that change is merged. The stack is in `docs/TECH_STACK.md` and the look follows the brand skill (`.claude/skills/brand`).

Requirements are numbered (R1, R2, …) so tests and reviews can refer to them.

---

## 0. The product

### Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for one salesperson, running on their own computer: a private Salesforce that does the everyday CRM essentials well, and feels sharp, modern and professional. No other systems are involved.

It has five sections: the **Dashboard** (the landing page, showing how sales are going), **Organizations**, **Contacts** (including leads and customers), **Deals**, and the **Pipeline** board. It keeps four kinds of record: organizations, contacts, deals and activities (notes, calls and emails, with follow-ups). It comes with a large set of realistic sample data, and every change is kept between restarts. It has a light mode, the default, and a dark mode, switched with a toggle on every page.

---

## 1. Architecture

```
accountable/
├── package.json            # root npm scripts, frontend/ as a workspace
├── pyproject.toml, uv.lock # Python project at the repo root
├── backend/
│   └── accountable/
│       ├── main.py         # FastAPI app, mounts the routers under /api, host check
│       ├── config.py       # database path, and "today", which tests can freeze (in process, or with ACCOUNTABLE_TODAY)
│       ├── constants.py    # stages, statuses and activity types, served by /api/meta
│       ├── db.py           # SQLAlchemy Core engine, tables, create_all
│       ├── repo.py         # shared queries: record lists, timelines
│       ├── schemas.py      # Pydantic request/response models
│       ├── money.py        # dollars ↔ cents
│       ├── rules.py        # business rules: probabilities, stage moves, deletes
│       ├── dashboard.py    # dashboard figures
│       ├── routers/        # meta, organizations, contacts, deals, activities, dashboard
│       ├── seed.py         # sample data generator, `npm run seed`
│       └── tests/          # pytest
├── frontend/
│   └── src/
│       ├── api/            # typed fetch client + TanStack Query hooks
│       ├── components/     # shared UI: DataTable, Badge, Money, Dialogs, Timeline…
│       ├── forms/          # record forms and their Zod schemas
│       ├── pages/          # Dashboard, Organizations, Contacts, Deals, Pipeline, detail pages
│       ├── theme/          # brand tokens (CSS variables) for light and dark mode, the mode toggle's state, fonts
│       └── lib/            # formatting (money, dates), stage metadata, board ordering
├── e2e/                    # Playwright Test
├── scripts/                # npm run check, its secrets scan and screenshot-baseline check, and the hooks' scripts
└── .github/workflows/      # CI: gitleaks, then npm run check:quick, on every push
```

- The frontend calls the backend's JSON API under `/api`. In development Vite proxies `/api` to the backend, so the browser sees one origin.
- Both servers listen on 127.0.0.1 only. The API refuses any request whose `Host` isn't `127.0.0.1` or `localhost`, so a web page on another site can't reach it through DNS rebinding.
- The backend keeps all data in one SQLite file. Its path comes from the `ACCOUNTABLE_DB` environment variable, defaulting to `backend/data/accountable.db` (git-ignored). Tests set their own path.
- On startup, if the database file doesn't exist yet, the backend creates it with its tables and fills it with the sample data. An existing database is never reseeded by itself, even if the user has deleted everything.
- All database access goes through SQLAlchemy Core expressions. No raw SQL strings.
- Business rules live in the backend (`rules.py`), so a stage change behaves the same whether it comes from the board or the edit form (R31). The frontend never computes a stage's probability or writes timeline entries itself.
- The light/dark mode is a display setting of the browser, not data: it is kept in the browser's `localStorage` under `accountable-theme` (`light` or `dark`), never in the database, and the backend knows nothing about it. A small inline script in `frontend/index.html` reads it and sets `data-theme` on `<html>` before the page first paints, so a reload in dark mode never flashes light (R8).

### Libraries

Mature libraries over custom code:

| Need | Library |
|---|---|
| Routing | React Router |
| Server state, caching, optimistic updates | TanStack Query |
| Data tables (sort, filter, search, pagination) | TanStack Table |
| Charts | Recharts |
| Drag and drop on the board | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`) |
| Forms and validation | React Hook Form + Zod |
| Dialogs, dropdowns, popovers, tooltips | Radix UI primitives |
| Toast messages | Sonner |
| Icons | Lucide React |
| Dates | date-fns |
| Fonts, offline | Fontsource packages for Instrument Sans and JetBrains Mono |
| Backend | FastAPI, Pydantic, SQLAlchemy Core, Uvicorn |
| Sample data | Faker, with a fixed seed |
| Running both servers | concurrently |

The app must work with no internet connection, so fonts are bundled through Fontsource, never loaded from Google Fonts at runtime (R3).

### Commands

| Command | Does |
|---|---|
| `npm install` | One-time setup: installs the frontend and root packages. The backend's packages are installed by `uv` on first run. |
| `npm run dev` | Starts the backend (port 8000) and the frontend (port 5173) together. The app is at http://127.0.0.1:5173. |
| `npm run seed` | Deletes all data and loads fresh sample data. |
| `npm test` | Runs backend unit tests, frontend unit tests and the end-to-end tests; fails if any fail, or if unit test coverage is under 80%. |
| `npm run check` | Runs every check in turn and fails if any fails: Prettier and ESLint (recommended TypeScript, React Hooks and jsx-a11y rules) for the frontend, ruff format and ruff check for the backend, a cyclomatic complexity of at most 15 per function, tsc and ty, gitleaks, and `npm test`. Ends with a summary of each check. |
| `npm run check:quick` | The same, without the end-to-end tests. |
| `npm run format` | Fixes the formatting with Prettier and ruff. |

All scripts are plain npm scripts calling `uv run …` and Node tools, so they work on Mac, Linux and Windows. `docs/STATUS.md` documents them.

---

## 2. Requirements

### General

- **R1** One command (`npm run dev`, after a one-time `npm install`) starts the app; opening the URL lands on the Dashboard.
- **R2** Every change is saved to the database immediately and is still there after a browser refresh and after the app restarts.
- **R3** The app works with no internet connection.
- **R4** `npm run seed` resets the data to the sample data.
- **R5** Laid out for laptop and desktop screens (1280 px wide and up; usable down to 1024 px, where the record tables fit with every column showing), in a light mode and a dark mode.
- **R6** No errors or warnings in the browser console during normal use.
- **R7** A toggle on every page (§5.3) switches between light and dark mode at once, without a reload, and the whole app follows: every section, panel, table, form, dialog, menu, tooltip, chart and toast message.
- **R8** Light mode is the default. The choice is remembered in the browser and is still in force after a refresh and after the app restarts; a reload in dark mode shows dark from the first paint. If the stored value is missing or not recognised, the app uses light mode. The device's own dark mode setting is ignored.
- **R9** Light mode looks exactly as it did before dark mode was added, apart from the toggle.

### Tables (Organizations, Contacts, Deals)

- **R10** Each table has a search box that filters rows as you type, matching any visible text column (case-insensitive).
- **R11** Clicking a column heading sorts by it; clicking again reverses; a third click clears. The heading shows the direction.
- **R12** Each table has an "Add" button that opens a form in a dialog.
- **R13** Each row has Edit (opens the same form, filled in) and Delete actions. Clicking the row elsewhere opens the record's page.
- **R14** Delete opens a confirmation dialog that names the record and says what happens to linked records, with counts (see R40–R42). Nothing is deleted until confirmed.
- **R15** Tables are paginated at 25 rows, with the total count shown ("150 contacts").
- **R16** Contacts has a status filter: All, Lead, Qualified, Customer, with the count for each.
- **R17** In the Deals table, an open deal whose close date is before today is marked late (see Design §5.4).

### Records and fields

- **R20 Organization**: name (required), website, industry, notes.
- **R21 Contact**: name (required), email, phone, job title, organization, status (lead, qualified, customer; default lead).
- **R22 Deal**: name (required), organization, main contact, stage (required; default New), value in USD (required, ≥ 0), probability of close (0–100), close date.
- **R23 Activity**: type (note, call, email; required), description (required), occurred at (date and time; required, default now), contact and/or deal (at least one), follow-up date (optional), done (default false).
- **R24** Email and website are checked for a plausible format when filled in. Forms show field errors inline and don't submit until fixed. The backend validates the same rules and returns 422 with field errors.
- **R25** In the deal form, choosing an organization narrows the main-contact list to that organization's contacts (with an option to show all). Choosing a contact with an organization fills in the organization if it's empty.

### Deal stages and probability

- **R30** Stages, in order, with their usual probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%. New, Qualified, Proposal and Negotiation are *open*; Won and Lost are *closed*.
- **R31** Any stage change, from the board or the edit form, goes through the same backend rule:
  1. probability is set to the new stage's usual probability (even if it was set by hand);
  2. a "Moved from {old} to {new}" timeline entry is created, linked to the deal and its main contact;
  3. if the new stage is Won or Lost, the close date becomes today;
  4. if the new stage is Won and the main contact's status isn't customer, it becomes customer, and a "Status changed from {old} to Customer" entry is created on the contact.

  When an edit changes the main contact and the stage together, "main contact" in steps 2 and 4 means the new one.
- **R32** Probability can be edited by hand in the deal form; that value is kept until the stage changes. If the form changes both the stage and the probability, the stage rule applies first and then the hand-set probability wins.
- **R33** A deal's close date can still be edited after it's won or lost; revenue counts in the month of that date.
- **R34** Status is never lowered automatically.
- **R35** A deal is *late* when it's open and its close date is before today.

### Deletes

- **R40** Deleting an organization keeps its contacts and deals and clears their organization.
- **R41** Deleting a contact deletes the activities that belong to the contact only (no deal), and clears the contact from activities that also belong to a deal. Deals where they were the main contact are kept with no main contact.
- **R42** Deleting a deal deletes all its activities, including stage-change entries.
- **R43** The confirmation dialog states the effect with counts, for example: "Delete Northwind Traders? Its 4 contacts and 3 deals will be kept, with no organization."

### Activities and timelines

- **R50** From a contact's or deal's page, "Log activity" opens a form for a note, call or email with an optional follow-up date.
- **R51** An activity logged from a deal is linked to the deal and its main contact (if any). One logged from a contact is linked to that contact only.
- **R52** Timelines show entries newest first, by occurred-at time:
  - Contact: activities linked to the contact, their own status changes, and every stage change of the deals where they're the main contact now, including changes made before they became the main contact.
  - Deal: activities linked to the deal, including its stage changes.
  - Organization: every entry from its contacts' and its deals' timelines, merged, without duplicates.
- **R53** Notes, calls and emails can be edited and deleted from the timeline. System entries (stage and status changes) can't be edited or deleted on their own.
- **R54** An activity with a follow-up date and not done is a *task*. It can be marked done (and undone) from the timeline and from the dashboard.

### Dashboard

- **R60** Figures, all computed by the backend from current data, with "today" as the server's local date. "The last 12 months" always means 12 whole calendar months, from the first day of the month 11 months ago to the last day of the current month, so a deal closed later this month counts in every figure.
  - **Open pipeline**: total value of open deals, and their count.
  - **Expected revenue**: sum of value × probability of open deals.
  - **Won this month**: revenue of deals won with close date in the current month, compared with last month.
  - **Win rate**: won ÷ (won + lost) by count, for deals closed in the last 12 months.
- **R61** Line chart: revenue won per month for the last 12 months, including the current month, with zero for empty months.
- **R62** Bar chart: deals won and deals lost per month for the same 12 months.
- **R63** Pipeline visual: a funnel with one band per open stage plus Won. Each band shows how much value reaches that stage: the value of deals now at that stage or any later stage, counting open deals and deals won in the last 12 months. Lost deals aren't counted. Each band also shows the deal count.
- **R64** A stage breakdown: for each open stage, the count, total value and expected revenue.
- **R65** Follow-ups: two lists, **Overdue** (follow-up date before today) and **Coming up** (today to 7 days ahead), not done, soonest first. Each shows the type, description, linked contact/deal (as links) and due date, with a checkbox to mark it done. One ticked there stays on the list, crossed out, until the page is left, so it can be unticked.
- **R66** Recent activity: the 10 latest timeline entries of any kind, with links to their records.
- **R67** The dashboard reflects changes as soon as they're made (a deal won, a follow-up added or done).

### Pipeline board

- **R70** Six columns, New to Lost, side by side; the board scrolls horizontally if it doesn't fit.
- **R71** A card shows the deal name, organization, value, probability, close date and the main contact's initials. Late deals are marked (R35). Clicking a card opens the deal.
- **R72** Dragging a card to another column changes its stage through R31. Dragging within a column reorders it. A card can be dropped at any position, and it stays exactly there after a refresh.
- **R73** The board header shows the total value and expected revenue of open deals; each column header shows its count, total value and expected revenue. Figures update the moment a card is dropped (optimistic update), and roll back with an error message if the save fails.
- **R74** Each column has an "Add deal" button that opens the deal form with the stage fixed to that column; the new deal goes to the top of the column.
- **R75** Dragging works with a mouse and with the keyboard (dnd-kit keyboard sensor).

---

## 3. Data model

SQLite, defined with SQLAlchemy Core `Table` objects. Ids are integer primary keys. Timestamps are stored as ISO strings in local time; dates as `YYYY-MM-DD`. Money is stored as integer cents to avoid rounding; the API sends and receives dollars as numbers with up to two decimals.

### organizations

| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| name | text, not null | |
| website | text | |
| industry | text | free text, with suggestions in the form |
| notes | text | |
| created_at, updated_at | text | |

### contacts

| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| name | text, not null | |
| email, phone, job_title | text | |
| organization_id | int FK → organizations, nullable | set null on delete |
| status | text, not null | `lead`, `qualified`, `customer` |
| created_at, updated_at | text | |

### deals

| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| name | text, not null | |
| organization_id | int FK, nullable | set null on delete |
| contact_id | int FK → contacts, nullable | main contact; set null on delete |
| stage | text, not null | `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost` |
| value_cents | int, not null | ≥ 0 |
| probability | int, not null | 0–100 |
| close_date | text | expected, or actual once closed |
| position | int, not null | order within its stage column, 0 at top |
| created_at, updated_at | text | |

### activities

| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| type | text, not null | `note`, `call`, `email`, or system types `stage_change`, `status_change` |
| description | text, not null | for system entries, the generated text |
| occurred_at | text, not null | |
| contact_id | int FK, nullable | |
| deal_id | int FK, nullable | |
| follow_up_date | text | user types only |
| done | bool, not null | default false |
| created_at, updated_at | text | |

A check keeps at least one of `contact_id` and `deal_id` set. Deletes in R40–R42 are carried out explicitly in `rules.py` inside one transaction, not left to the database, so the rules are visible and tested. Indexes on every foreign key, on `deals(stage, position)` and on `activities(follow_up_date, done)`.

### Ordering on the board

`position` is a dense integer order per stage. Moving a deal calls one endpoint with the target stage and index; the backend, in one transaction, closes the gap in the old column, opens a slot in the new one and writes the deal there. With about 100 deals this is cheap and keeps positions simple.

---

## 4. API

JSON over HTTP under `/api`. Errors use FastAPI's shape: 404 for a missing record, 422 for validation errors with field details.

### Organizations
- `GET /api/organizations` — all, each with `contact_count`, `deal_count`, `open_value`
- `POST /api/organizations`, `GET/PUT/DELETE /api/organizations/{id}`
- `GET /api/organizations/{id}` includes its contacts and deals
- `GET /api/organizations/{id}/timeline`
- `GET /api/organizations/{id}/delete-impact` → `{contacts, deals}`

### Contacts
- `GET /api/contacts` — all, with organization name; optional `?status=`
- `POST`, `GET/PUT/DELETE /api/contacts/{id}`; `GET` includes organization and deals where they're the main contact
- `GET /api/contacts/{id}/timeline`
- `GET /api/contacts/{id}/delete-impact` → `{activities_deleted, activities_kept, deals_unlinked}`

### Deals
- `GET /api/deals` — all, with organization and contact names and `is_late`
- `POST /api/deals` — a new deal goes to position 0 of its stage
- `GET/PUT/DELETE /api/deals/{id}`; a `PUT` that changes the stage applies R31
- `POST /api/deals/{id}/move` `{stage, index}` — board drag; applies R31 if the stage changes
- `GET /api/deals/{id}/timeline`
- `GET /api/deals/{id}/delete-impact` → `{activities}`

### Activities
- `POST /api/activities` — body includes `contact_id` and/or `deal_id`; if only `deal_id` is given, the backend adds the deal's main contact (R51)
- `PUT/DELETE /api/activities/{id}` — 409 for system entries
- `PATCH /api/activities/{id}/done` `{done}`

### Dashboard
- `GET /api/dashboard` — everything in R60–R66 in one response: `kpis`, `monthly` (12 months of `{month, revenue_won, won_count, lost_count}`), `funnel`, `stages`, `overdue`, `upcoming`, `recent`

### Meta
- `GET /api/meta` — stages with their order, labels and usual probabilities; statuses; activity types. The frontend reads these instead of hard-coding them.

The frontend uses TanStack Query. After any change it invalidates the affected queries (the record, its lists and timelines, and the dashboard), so every screen stays in step (R67). Board moves update the cache optimistically (R73).

---

## 5. Design

### 5.1 Brand foundations

The approved look is the clickable mockup "Accountable mockup B" (https://claude.ai/artifact/DqsBytuUjo1Pk13VYdQjDy, visible to its owner). Where this section and the mockup differ, this section wins.

From the brand skill, which takes priority over general design guidance.

**Fonts** (bundled through Fontsource)
- Instrument Sans for headings, body and UI.
- No Instrument Serif and no italics in the app: headings and empty states stay in plain Instrument Sans, so the interface reads strict and businesslike. The serif is kept for marketing material.
- JetBrains Mono for numbers that are read as figures: money, percentages, counts in KPI tiles, dates in tables and timelines, record ids. Use tabular figures so columns line up.

**Type scale**: page title 28/600, section title 18/600, body 14/400, small and labels 12/500, KPI figure 32/500 in JetBrains Mono.

**Modes.** There are two modes, light (the default) and dark. Each mode is one set of values for the same color tokens, all in `frontend/src/theme/tokens.css`: light under `:root`, dark under `:root[data-theme='dark']`. Components use only the tokens, never a raw color and never a dark-only override of their own, so everything follows the mode by itself (R7). Each mode also sets `color-scheme` (`light` or `dark`), so native scrollbars, date pickers and form controls match.

**Color tokens** (CSS variables in `frontend/src/theme/tokens.css`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F0F4F5` | `#04232E` | page background |
| `--panel` | `#FFFFFF` | `#000000` black | panels, cards, dialogs, menus, tooltips, toasts |
| `--rail` | `#073B4C` Midnight | `#073B4C` Midnight | the navigation rail |
| `--rail-ink` | `#CDD8DB` Sea Mist | `#CDD8DB` Sea Mist | text and icons on the rail |
| `--ink` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | text, icons |
| `--ink-muted` | Midnight at 65% | Sea Mist at 65% | secondary text |
| `--ink-faint` | Midnight at 10% | Sea Mist at 12% | table row dividers, input outlines, hover fills, chart grid lines |
| `--primary` | `#06D6A0` Sea Green, Midnight text | same | primary buttons, Won, positive figures |
| `--secondary` | `#FFC145` Marigold, Midnight text | same | Qualified, highlights |
| `--tertiary` | `#F78C6B` Coral, Midnight text | same | Proposal |
| `--info` | `#118AB2` Cerulean, white text | same | Lead status, Negotiation, focus ring |
| `--alert` | `#EF476F` Raspberry, white text | same | late deals, overdue follow-ups, delete actions, errors |
| `--primary-text` | Sea Green darkened (around `#047A5B`) | Sea Green lightened (around `#5CE8C1`) | Sea Green used as small text |
| `--secondary-text` | Marigold darkened (around `#8A5A00`) | Marigold lightened (around `#FFD27A`) | Marigold used as small text |
| `--info-text` | Cerulean darkened (around `#0B6F90`) | Cerulean lightened (around `#5CC3E6`) | links, Cerulean used as small text |
| `--alert-text` | Raspberry darkened (around `#C2264D`) | Raspberry lightened (around `#FF7A98`) | Raspberry used as small text: late dates, overdue labels, field errors |
| `--on-fill` | Midnight | Midnight | text on Sea Green, Marigold, Coral and Sea Mist fills: primary buttons, the Accountable mark, badges |
| `--on-fill-strong` | white | white | text on Cerulean, Raspberry and Midnight fills |
| `--btn-dark` | Midnight | Midnight | the dark button ("Find a contact") |
| `--lost` | Midnight at 35% (`#A8BAC0`), Midnight text | `#3D5660`, Sea Mist text (`--lost-text`) | the Lost stage |
| `--alert-tint`, `--secondary-tint` | light Raspberry and light Marigold tints | dark Raspberry and dark Marigold tints (the color at about 16% on black) | overdue and due-today follow-up cards |
| `--shadow` | `0 1px 2px` Midnight at 6% | none | lifting panels off the page |
| `--shadow-pop`, `--shadow-tip`, `--shadow-dialog`, `--shadow-lift` | soft Midnight shadows | a faint Sea Mist ring (Sea Mist at 16–24%) with a black shadow | menus, comboboxes, chart tooltips, dialogs, and a card being dragged: in dark mode a black pop-up over a black panel needs the ring to show its edge |
| `--toast-bg`, `--toast-text`, `--toast-border` | Sonner's own light colors (white, near-black, light grey), so toasts look as they did | `--panel`, `--ink`, `--ink-faint` | toast messages |

Other colors the app needs (input outlines, hover fills, the board's column tints, translucent closed-stage cards, the active rail tint, chart grid, cursor and baseline) are tokens too, each with a light value equal to the color it replaced. A unit test fails on any hex, `rgb()` or `hsl()` color in the frontend outside `tokens.css`. `--ink` is only ever text on the page's own surfaces: text on a brand fill uses `--on-fill` or `--on-fill-strong`, which stay the same in both modes. The stage colors below are tokens (`--stage-new` … `--stage-lost`), not hex values in the code.

The brand fills (Sea Green, Marigold, Coral, Cerulean, Raspberry) are the same in both modes and keep their own text color, so badges, buttons, stage dots and chart series look the same on either background.

**Contrast.** `--ink` and the text tokens (`--primary-text`, `--secondary-text`, `--info-text`, `--alert-text`) reach at least a 4.5:1 contrast ratio on the panels of their mode: the darkened values on white in light mode, the lightened values on black in dark mode. In dark mode they, and `--ink-muted`, also reach 4.5:1 on the `#04232E` page background. A unit test checks both modes from `tokens.css`. Sea Green and Marigold are never used for small text at full brightness in either mode.

**Stage colors**, used on badges, board column headers, chart series and the funnel:

| Stage | Color |
|---|---|
| New | Sea Mist `#CDD8DB`, Midnight text |
| Qualified | Marigold |
| Proposal | Coral |
| Negotiation | Cerulean |
| Won | Sea Green |
| Lost | `--lost`: Midnight at 35% with Midnight text in light mode, `#3D5660` with Sea Mist text in dark mode, so lost deals recede in both |

Stage colors are the same in both modes apart from Lost. Raspberry is kept for what needs attention (late, overdue, delete), so it isn't a stage color.

**Contact status colors**: Lead = Cerulean, Qualified = Marigold, Customer = Sea Green.

**Surfaces**: panels are white in light mode and black in dark mode, rounded (16 px radius for page panels and pipeline-strip cards; 8 px for cards on the board and for inputs), with no outline. In light mode a very soft shadow (`0 1px 2px` Midnight at 6%) lifts them off the page; in dark mode there is no shadow, and the black panels stand apart from the `#04232E` page by their color alone. No borders on one edge of a panel, no single-line rule across the top of the page, and no gradient fills except, if at all, a subtle one on the funnel bands.

**Spacing**: 4 px base. Page padding 32 px top and 40 px sides; gaps between panels 24 px; panel padding 24–32 px.

### 5.2 Tone and formatting

- Plain business English, short labels, no jargon, no exclamation marks. Buttons say what they do: "Add deal", "Log activity", "Delete contact".
- Money always shows its currency: `$48,500 USD` in tables, cards and detail pages; on chart axes and in tight spots a compact form like `$1.2M` with "USD" in the chart's title or axis label. Cents are shown only when not zero.
- Probability: `75%`. Dates: `12 Mar 2026` in tables and timelines; relative wording for follow-ups ("Due tomorrow", "3 days overdue"). Times in timelines: `14:30`.
- Empty states say what's missing and offer the action: "No activities yet. Log the first one."
- Error toasts say what failed and what to do: "Couldn't save the deal. Check your connection to the app and try again."

### 5.3 Layout and navigation

- Navigation rail: a full-height Midnight column, 88 px wide, fixed to the left edge and staying in place as the page scrolls. At the top, the Accountable mark (a Sea Green rounded square with "A"). Below it, one item each for Dashboard, Pipeline, Deals, Contacts and Organizations: a 22 px Lucide icon over a 10 px label ("Home", "Pipeline", "Deals", "Contacts", "Orgs"), in Sea Mist. The current section has a Sea Green tint fill and Sea Green icon and label. At the foot of the rail, the **mode toggle** (R7): a button styled like the rail items, a 22 px Lucide icon over a 10 px label, in Sea Mist. In light mode it shows a Moon icon and "Dark"; in dark mode a Sun icon and "Light", so it always says what it switches to. Its accessible name is "Switch to dark mode" or "Switch to light mode". The rail stays Midnight in both modes. Below 860 px wide the rail becomes a row across the top, with the toggle at its right end.
- Main area on the page background (`--bg`), up to 1360 px wide. Each page starts with a header row: page title on the left; search and the primary action ("Add contact") on the right. Page titles are plain: no serif, no italic.
- Detail pages have a breadcrumb back to their list ("Contacts / Priya Shah").
- Routes: `/` Dashboard, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. Table search, sort, filter and page live in the URL query string, so a refresh keeps them.

### 5.4 Shared components

Every component takes its colors from the tokens (§5.1), so each one below looks right in both modes without code of its own for dark mode.

- **DataTable** (TanStack Table): panel; header row in 12/500 Midnight-muted with sort arrows; rows 48 px, divided by faint lines; hover fill `--ink-faint`; row actions (Edit, Delete) appear as icon buttons at the right, always visible for keyboard users. Pagination at the foot with the total count.
- **Badge**: pill with the stage or status color and its text color.
- **Late marker**: a Raspberry "Late" badge next to the close date, and the date itself in Raspberry. On a board card, a Raspberry pill "Late · 12 days".
- **Money**: renders JetBrains Mono with currency (§5.2).
- **FormDialog** (Radix Dialog + React Hook Form + Zod): 520 px wide, title "Add deal" / "Edit deal", labelled fields, required fields marked, Cancel and a primary Save button. Escape and Cancel close without saving. Selects for organization and contact are searchable comboboxes.
- **ConfirmDialog**: title "Delete {name}?", the effect from R43 as body text, Cancel and a Raspberry "Delete" button. Focus starts on Cancel.
- **Timeline**: a vertical list; each entry has a round icon in its type color (note, call, email, or a stage/status icon for system entries), the description, linked records as links, and the date and time. Follow-ups show "Follow up 14 Mar" with a done checkbox; overdue ones in Raspberry. User entries have Edit and Delete in a menu. System entries are styled quieter (muted text, smaller icon).
- **Toasts** (Sonner) confirm saves and deletes ("Deal saved") and report errors. Their colors come from the toast tokens (§5.1) through Sonner's `--normal-bg`, `--normal-text` and `--normal-border` variables, so they follow the mode and look as before in light mode.
- **Charts** (Recharts): axis labels, ticks and tooltips use `--ink-muted` and `--panel`, grid lines `--ink-faint`, series the brand fills; colors are read from the tokens, so a chart redraws in the new mode when the toggle is used.

### 5.5 Screens

**Dashboard** (approved mockup: "Accountable mockup B", the Midnight rail with the pipeline strip first)
- Header: "Dashboard · Dec 2026" (the month and year in regular weight, muted), with "Find a contact" (Midnight button) and "Add deal" (Sea Green button) on the right.
- **Pipeline strip** first, under a "Pipeline" heading with a Raspberry "6 late" badge when deals are late and an "Open the board →" link. Six cards in a row, one per stage, in stage order: the stage badge and deal count; the total value in JetBrains Mono; expected revenue for open stages, "Last 12 months" for Won and Lost; then the first three deals as chips (name and value, or "Late" in Raspberry). Won and Lost cards are slightly translucent so the open stages lead. A card opens the board. This also covers the stage breakdown (R64).
- **Figures and revenue** in one wide panel: four KPI figures across the top (Open pipeline, Expected revenue, Won this month with its change on last month, Win rate), each with an uppercase 12 px label, a 36 px JetBrains Mono figure and a supporting line. Below them, the **Revenue won** line chart for 12 months (Cerulean line with a soft area beneath, dots with a tooltip, the 12-month total at the top right).
- Two columns below, 3:2:
  - Left: **Follow-ups** with a Raspberry "N overdue" badge and an "N this week" badge, as cards in two columns (overdue on the Raspberry tint `--alert-tint`, due today on the Marigold tint `--secondary-tint`, the rest on the page background), each with a done checkbox, the description, its linked deal and contact, and "3d late", "Today" or a date. Under it, **Recent activity**: the latest entries with a small dot in the type's color, the time and links.
  - Right: **Pipeline funnel** (R63): bands narrowing from New to Won in stage colors, each labelled with stage and value, with a line saying it counts open deals plus deals won in the last 12 months. Under it, **Deals won and lost**: one column per month, won as Sea Green bars above a baseline and lost as bars in the Lost color (`--lost`) below it.
- Every element links through: a strip card or funnel band goes to the board, a follow-up to its contact or deal.

**Pipeline**
- Header: title, the board totals (open value and expected revenue), and "Add deal".
- Six columns of fixed width (272 px) in a horizontally scrolling row. Column header: stage name with a stage-color dot, count, total value, expected revenue (open stages only; Won and Lost show total value only), and a "+" to add a deal in that stage.
- Each column scrolls vertically on its own if it's taller than the screen.
- Cards: panel color (white, or black in dark mode), 8 px radius, deal name (14/600), organization (muted), value in JetBrains Mono, probability, close date, contact initials. While dragging: the card lifts with a stronger shadow, and a placeholder shows where it will land; the target column gets a light tint.
- Won and Lost columns have a slightly muted background so the open stages read as the working area.

**Organizations list**: columns Name, Industry, Website (link, opens in a new tab), Contacts, Deals, Open value.
**Organization page**: details panel (name, industry, website, notes, Edit/Delete) at the top left; Contacts and Deals tables in panels below it; the merged timeline in a right-hand column.

**Contacts list**: status filter as a segmented control with counts above the table; columns Name, Organization, Job title, Email, Phone, Status.
**Contact page**: details panel with status badge and organization link; their deals in a small table; timeline on the right with "Log activity".

**Deals list**: columns Name, Organization, Contact, Stage, Value, Probability, Expected revenue, Close date. Late deals marked.
**Deal page**: header with name, stage badge, value; details panel (organization, main contact, probability, close date, expected revenue), a stage selector that applies R31; timeline on the right with "Log activity".

### 5.6 Accessibility and polish

- All actions reachable by keyboard; visible focus ring (2 px Cerulean outline, offset).
- Color is never the only signal: late deals and overdue follow-ups also have text ("Late", "Overdue").
- Charts have accessible titles and a tooltip on hover; figures are also in text nearby (KPI tiles, stage table).
- Loading states use skeleton blocks the size of the content, not spinners, so the layout doesn't jump.
- Transitions are short (150 ms) and respect `prefers-reduced-motion`. Switching mode is instant, with no color transition.
- The mode toggle is a real button, reachable by keyboard like the rail links, with the focus ring in both modes.

---

## 6. Sample data

`seed.py` generates the sample data with Faker and a fixed random seed, so it's the same every time apart from dates, which are relative to the day it's run so the dashboard always looks current.

- **About 50 organizations** in at least eight industries (software, manufacturing, retail, healthcare, logistics, finance, construction, hospitality, education), with plausible names, websites and short notes.
- **About 150 contacts**, mostly linked to organizations (a few without one), with job titles that fit, and a mix of statuses: roughly 50% lead, 25% qualified, 25% customer.
- **About 100 deals** with realistic names ("Warehouse scanners – 40 units") and values from $2,000 to $250,000 USD:
  - about 35 open across New, Qualified, Proposal and Negotiation, with close dates mostly over the next 3 months, and 5–8 late;
  - about 40 won, spread over the past 12 months with an upward trend so the line chart tells a story;
  - about 25 lost, spread over the past 12 months;
  - a few with a hand-set probability different from their stage's usual one.
  - Contacts of won deals are customers, consistent with R31.
- **About 400 activities**: notes, calls and emails across contacts and deals over the past year, plus stage-change entries that match each deal's stage history. Between 8 and 12 follow-ups are overdue, 8–12 due in the next 7 days, some further out, and many done.

`npm run seed` drops and recreates the tables, then loads the data. It prints what it did ("Loaded 50 organizations, 150 contacts, 100 deals, 400 activities.").

---

## 7. Testing

`npm test` runs all three suites and fails if any fail. Tests use their own database (`ACCOUNTABLE_DB` pointing at a temporary file), so your data is never touched. The end-to-end servers also run on a fixed date (`ACCOUNTABLE_TODAY=YYYY-MM-DD`, which the backend uses as "today" and for the sample data's dates; without it the real date is used), and each test page's clock is fixed to the same day, so screenshots compare the same data on any day.

Unit test coverage is at least 80% on each side: the backend's line and branch coverage together (pytest-cov), and each of the frontend's statements, branches, functions and lines (Vitest with v8). The frontend's entry point (`main.tsx`), test helpers and type declarations are not counted.

`npm run check` adds the static checks. Its secrets step scans every commit on every branch, then the files git sees in the working tree, tracked or not. Git-ignored files, such as the `.env` that holds your own keys, aren't scanned there; a `.env` that was ever committed is found by the history scan.

**Backend (pytest)**, against a temporary database through FastAPI's test client:
- CRUD and validation for each record type (R20–R24).
- Stage rule R31–R34 from both `PUT` and `move`: probability reset, timeline entry on deal and contact, close date set to today, contact promoted on Won and never demoted, hand-set probability kept until the stage changes.
- Board ordering: moves within and across columns produce dense, correct positions.
- Deletes R40–R42 and the delete-impact counts.
- Timelines R52, including the organization's merged timeline without duplicates.
- Dashboard figures R60–R66 against a small hand-made dataset with known answers, including month boundaries and the 7-day window.
- Seed: counts and the mix described in §6.

**Frontend (Vitest + Testing Library)**: money, date and relative-date formatting; stage metadata; form validation; table search and sort behaviour; optimistic board update and rollback; the contrast of the text tokens in both modes (§5.1); the mode toggle and its stored value, including a missing or unrecognised value falling back to light (R8).

**End to end (Playwright Test with installed Chrome)**: starts the backend and frontend on test ports with a fresh seeded test database, then walks through what a salesperson does:
1. Landing on the dashboard with sample data showing on every section.
2. Add, search, sort, edit and delete an organization, a contact and a deal; confirm the delete dialog text; refresh and check the changes are kept.
3. Filter contacts by status; open each record type and see its linked records.
4. Drag a deal to another column and within a column; check stage, probability, totals and the Deals table; refresh and check the order.
5. Log an activity with a follow-up; see it in the timeline and on the dashboard; mark it done.
6. Win a deal and see the dashboard figures and the contact's status change.
7. Switch to dark mode with the toggle, see the page, a dialog and a toast in dark colors, reload and find it still dark from the first paint, then switch back to light (R7, R8).
8. Fail the test on any console error.

A light-mode screenshot test compares the dashboard, the pipeline, a record table and a dialog in light mode with baseline screenshots taken before dark mode was added, with the mode toggle hidden while the screenshots are taken, so light mode is proven unchanged (R9). The browser's clock is fixed to the same day as the servers', and the API answers wait until the bundled fonts have loaded, so charts and native controls are measured with the right fonts and the screenshots are the same on every run. Each platform keeps its own baselines. Layout tests check 1280 px, 1024 px and below 860 px; an offline test checks that nothing is loaded from the internet and the bundled fonts are used; a seed test checks that `npm run seed` brings back exactly the sample data.

Tests are necessary but not enough: before a change is called done, someone uses every section and action it touches in a real browser, the way a salesperson would, and checks each screen by eye with the console open and empty.

---

## 8. Not in the product

Accountable doesn't have: sign-in, user accounts or several users; following the device's own dark mode setting; phone layouts; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data. It runs only on the computer it's started on. Any of these can be added by a future change, which updates this spec.
