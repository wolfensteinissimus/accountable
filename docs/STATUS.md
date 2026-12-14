# Status

The MVP was built in phases, following `docs/changes/mvp/plan.md`.

## Done

- `docs/changes/mvp/intent.md`: the MVP intent, with open points settled by interviewing the product owner.
- `docs/spec.md`: requirements and design for the MVP.
- Design direction chosen from three clickable mockups: the Midnight navigation rail with the pipeline strip first on the dashboard, plain type with no italics. §5 of the spec records it.
- `docs/changes/mvp/plan.md`: files, order of work, risks, and seven phases with the tests that prove each.
- Phase 1, project skeleton: npm workspace and scripts, uv project, FastAPI with `/api/meta`, Vite + React app with brand tokens, bundled fonts and the navigation rail; pytest, Vitest and Playwright wired into `npm test`.

- Phase 2, database and sample data: four SQLAlchemy Core tables, a new database is created and seeded on startup, `npm run seed` resets to the sample data (50 organizations, 150 contacts, 100 deals, 400 notes, calls and emails plus the matching stage and status entries).

- Phase 3, organizations, contacts and deals: CRUD API with validation, the stage rule (R31–R34) on deal edits, explicit deletes with impact counts; tables with search, sort and paging kept in the URL, forms with searchable selects, delete confirmations that state the effect, and detail pages with linked records.

- Phase 4, activities and timelines: log, edit and delete notes, calls and emails with follow-ups; a deal's activities also go to its main contact; contact, deal and merged organization timelines; stage and status entries are fixed; a stage selector on the deal page.

- Phase 5, pipeline board: six columns with dnd-kit, drag between and within columns by mouse or keyboard (Left/Right between columns), order kept after a reload, optimistic totals with rollback, "Add deal" per column.

- Phase 6, dashboard: `GET /api/dashboard` (KPIs, 12 months of revenue and won/lost, funnel, stage strip, follow-ups, recent activity); the screen per spec §5.5 with Recharts, a hidden table behind each chart, follow-ups that can be ticked done, every section refreshed after any change.

- Phase 7, journey and polish: one end-to-end test that takes a deal from a new organization and lead to Won and checks every screen and a reload; layout tests at 1280 px, 1024 px and below 860 px; an offline test with the bundled brand fonts; a test that `npm run seed` brings back exactly the sample data. At 1024 px the record tables now fit with every column showing: emails wrap at the "@" and cells are tighter.

- Review fixes (`docs/review.md`):
  - editing a deal's contact and stage together now links the stage entry to the new contact and promotes them;
  - the dashboard's 12 months run to the end of the current month, so a win dated later this month counts in every figure;
  - a contact's timeline shows the stage changes of deals they are now the main contact of, including earlier ones;
  - follow-ups on the dashboard show their type and due date, and one ticked there can be unticked;
  - the API refuses requests not addressed to 127.0.0.1 or localhost (DNS rebinding).

The MVP in `docs/spec.md` is complete.

- Docs reorganized for future changes: `docs/spec.md` now describes the whole product as it stands, with the problem statement, and is the source of truth; the MVP's intent and plan moved to `docs/changes/mvp/`; each future change gets `docs/changes/<branch name>/`. `AGENTS.md` and `docs/review.md` updated to match, and both point to the coding standards in `docs/standards.md`.

- Enforced standards: `npm run check` (and `check:quick` without the end-to-end tests) runs Prettier, ESLint with the recommended TypeScript, React Hooks and jsx-a11y rules, ruff format and ruff check, a complexity limit of 15 per function, tsc and ty, gitleaks, and the tests with at least 80% unit coverage; `npm run format` fixes the formatting. What the checks found was fixed without loosening any rule:
  - the backend's routes take their database connection as FastAPI's `Annotated` dependency; inserts read the new id with `RETURNING`; stages are a typed dictionary; the sample data generator is split into steps and still produces exactly the same data;
  - the deal, contact and timeline components are split into smaller pieces; form dialogs no longer use `autoFocus`, since the dialog already focuses its first field (in the activity form that's now the Type choice); the organization and contact pickers say which list they control;
  - unit tests for the list pages, the three detail pages and the pipeline board, taking frontend coverage from about 50% to over 85% on every measure.

- Feedback in the loop: a lefthook pre-commit hook (`lefthook.yml`, installed by `npm install`) formats the staged files, then runs ESLint, ruff check, tsc, ty and gitleaks on the staged changes; two Claude Code hooks in `.claude/settings.json`, one running `npm run check:quick` at the end of each turn and sending failures back once, the other refusing edits to `.env`. The scripts are in `scripts/hooks/`.

- CI: `.github/workflows/ci.yml` runs one job, `check`, on every push to any branch. It installs gitleaks (checksum verified) and scans every commit on every branch before installing anything else, then installs Node 26 and the latest uv and runs `npm run check`, with the end-to-end tests in the runner's own Google Chrome. If it fails, the Playwright HTML report (written only in CI) and the test results are uploaded. It uses no secrets.

- Harness discipline: `docs/IMPROVE.md`, followed at Deploy after the review fixes and before the merge, as `AGENTS.md` says.

### Dark mode (branch `dark-mode`, `docs/changes/dark-mode/`)

- Phase 0, light mode recorded: the backend honours `ACCOUNTABLE_TODAY`, the end-to-end servers and every test page's clock run on 15 June 2026, and `e2e/light-screenshots.spec.ts` compares the dashboard, the pipeline, the Contacts table, a deal page and the "Add deal" dialog with baselines taken on the code before dark mode. Mac and Linux baselines are committed, the Linux ones from a CI run on the code before dark mode.
- Phase 1, every color a token: the 65 raw colors in `global.css`, `stages.ts`, the two charts, `DealPage.tsx` and the toaster now come from `tokens.css`; `tokens.test.ts` keeps it that way. The light screenshots match pixel for pixel.
- Phase 2, dark values: `:root[data-theme='dark']` in `tokens.css`; `contrast.test.ts` checks both modes, including text on fills.
- Phase 3, the toggle: `theme/mode.ts`, the inline script in `index.html` (dark from the first paint) and `ModeToggle` at the foot of the rail.
- Phase 4, proof: `e2e/dark-mode.spec.ts`, and the four screenshots in `docs/changes/dark-mode/`. Every section, dialog, menu, combobox, tooltip, toast and the board while dragging was checked by eye in both modes with the console empty.
- Review (`docs/changes/dark-mode/review.md`): both fixes are in: the spec's Won/Lost line, and the Linux screenshot baselines, taken in CI from the code before dark mode plus the Phase 0 tests. CI then caught two end-to-end races on its slower runner (a heading matched by substring, the board scrolled before it loaded); both are fixed.
- Harness (`docs/IMPROVE.md`):
  - `npm run check` now fails when a screenshot baseline exists for only one of Mac and Linux.
  - `AGENTS.md` says pushed work is done when CI passes, and that a change should search the spec and plan for any wording it makes stale.
  - Reviews are kept in the change's folder.
  - `IMPROVE.md` says where to look for repeated mistakes, and its file names now match the real ones.

### Multi-user (branch `multi-user`, `docs/changes/multi-user/`)

- `docs/changes/multi-user/intent.md`: the intent, with open points settled with the product owner.
- The spec split by area: `docs/spec.md` is now a short summary with an index, and the detail is in one file per area in `docs/specs/`. The wording, requirement numbers and section numbers are unchanged. `AGENTS.md` and `docs/review.md` say how to read, update and review the area files.
- The spec describes the product with this change, ahead of the build: new area files `sign-in.md`, `search.md` and `deployment.md`, and the others updated. None of it is built yet.
- `docs/changes/multi-user/plan.md`: the files grouped into ten parts that don't share a file, the four new dependencies and why each is needed, a Phase 0 for the shared ground and then three phases (sign-in and the database, search, the user menu), the risks, and the unit, end-to-end and by-hand proof.

## How to run it

Needs Node 20+, [uv](https://docs.astral.sh/uv/), Google Chrome (for the end-to-end tests) and [gitleaks](https://github.com/gitleaks/gitleaks#installing) (for `npm run check`: `brew install gitleaks` on a Mac, `winget install -e --id Gitleaks.Gitleaks` on Windows).

```bash
npm install        # frontend and test tooling
uv sync            # Python 3.12 and the backend
npm run dev        # API on http://127.0.0.1:8000, app on http://127.0.0.1:5173
```

The first start creates `backend/data/accountable.db` and loads the sample data. Changes are kept between restarts.

```bash
npm run seed       # wipe the database and load the sample data again
npm test           # backend (pytest), frontend (Vitest), then end to end (Playwright in Chrome), with unit coverage ≥ 80%
npm run check      # every check: formatting, linting, complexity, types, secrets, then npm test
npm run check:quick  # the same without the end-to-end tests
npm run format     # fix the formatting
```

The end-to-end tests start their own servers on ports 8100 and 5180 with a separate database in `e2e/.data/`, so they don't touch your data.

## Manual check (success criterion 8)

Done in Chrome at 1440 px and 1024 px with the console open: dashboard, pipeline (mouse and keyboard moves), deals, contacts, organizations and the three detail pages, adding, editing and deleting each record type, logging and completing activities. No console errors or warnings. `npm run seed` restored the sample data, and a record added before a restart was still there after it.

## Next

What the product doesn't do yet is listed in `docs/spec.md` §8. Each new change starts with its own intent in `docs/changes/<branch name>/`.
