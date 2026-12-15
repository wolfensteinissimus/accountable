# Architecture

Part of the Accountable spec; the index is in `docs/spec.md`. How the app is put together: code layout, settings, startup, libraries, commands, and the conventions every table and API route shares.

See also: each area's own file for its tables and routes; `sign-in.md` for how requests are checked; `deployment.md` for Render; `testing.md` for the checks.

## 1. Architecture

```
accountable/
├── package.json            # root npm scripts, frontend/ as a workspace
├── pyproject.toml, uv.lock # Python project at the repo root
├── render.yaml             # the web service on Render
├── backend/
│   └── accountable/
│       ├── main.py         # FastAPI app, mounts the routers under /api, host check, serves the built frontend
│       ├── config.py       # the settings, the time zone, and "today", which tests can freeze (in process, or with ACCOUNTABLE_TODAY)
│       ├── auth.py         # checks the token, finds the person making the request
│       ├── people.py       # the people table, names from emails
│       ├── constants.py    # stages, statuses and activity types, served by /api/meta
│       ├── db.py           # SQLAlchemy Core engine and tables, for SQLite and Postgres
│       ├── migrations/     # database migrations, run at startup
│       ├── repo.py         # shared queries: record lists, timelines
│       ├── schemas.py      # Pydantic request/response models
│       ├── money.py        # dollars ↔ cents
│       ├── rules.py        # business rules: probabilities, stage moves, deletes
│       ├── dashboard.py    # dashboard figures
│       ├── search.py       # search across the record types
│       ├── routers/        # meta, me, search, organizations, contacts, deals, activities, dashboard
│       ├── seed.py         # sample data generator, `npm run seed`
│       └── tests/          # pytest
├── frontend/
│   └── src/
│       ├── api/            # typed fetch client + TanStack Query hooks
│       ├── auth/           # the Supabase client, the session, the sign-in screen
│       ├── components/     # shared UI: TopBar, Search, UserMenu, DataTable, Badge, Money, Dialogs, Timeline…
│       ├── forms/          # record forms and their Zod schemas
│       ├── pages/          # Dashboard, Organizations, Contacts, Deals, Pipeline, detail pages
│       ├── theme/          # brand tokens (CSS variables) for light and dark mode, the theme choice, fonts
│       └── lib/            # formatting (money, dates), stage metadata, board ordering
├── e2e/                    # Playwright Test, and the stand-in for Supabase Auth that the tests sign in to
├── scripts/                # npm run check, its secrets scan and screenshot-baseline check, and the hooks' scripts
└── .github/workflows/      # CI: gitleaks, then npm run check:quick, on every push
```

- The frontend calls the backend's JSON API under `/api`. In development Vite proxies `/api` to the backend; built, FastAPI serves both (R100). Either way the browser sees one origin.
- On your own computer, the servers listen on 127.0.0.1 only. The app refuses any request whose `Host` isn't `127.0.0.1`, `localhost` or, on Render, the service's own host name, so a web page on another site can't reach it through DNS rebinding.
- Every `/api` route needs a signed-in person (R82, R83).
- The team's data is in Postgres on Supabase. The same code also runs on a SQLite file, which the tests use, and behaves the same on both. The differences between the two that matter are in §3.
- On startup the backend brings the database up to date with its migrations. If it had no Accountable tables before, it's then filled with the sample data. An existing database is never reseeded by itself, even if people have deleted everything. A start that's migrating or seeding Postgres holds a lock, so two starting at once can't both do it.
- A SQLite file made before migrations existed is recognised and brought up to date with its data kept.
- All database access goes through SQLAlchemy Core expressions, and migrations through their library's operations. No raw SQL strings.
- Business rules live in the backend (`rules.py`), so a stage change behaves the same whether it comes from the board or the edit form (R31). The frontend never computes a stage's probability or writes timeline entries itself.
- The theme is a display setting of the browser, not data: the choice is kept in the browser's `localStorage` under `accountable-theme` (`light`, `dark` or `system`), never in the database, and the backend knows nothing about it. It stays after signing out. A small inline script in `frontend/index.html` reads it, checks the device's setting when the choice is System, and sets `data-theme` on `<html>` before the page first paints, so a reload in dark mode never flashes light (R8).

### Settings

On your own computer the settings are read from `.env` at the repo root, which git ignores. On Render they're entered in its dashboard (R101). A variable already set in the environment wins over `.env`.

| Setting | What it is |
|---|---|
| `DATABASE_URL` | the Postgres connection string from Supabase. It holds the database password, so only the backend reads it |
| `SUPABASE_URL` | the Supabase project's address. Must be `https`, except for the tests' stand-in on 127.0.0.1 |
| `SUPABASE_PUBLISHABLE_KEY` | the key the browser signs in with. It's meant to be public |
| `ACCOUNTABLE_TIMEZONE` | the team's time zone, such as `Europe/London`, which decides what "today" is and the times that are stored. Without it, the computer's own time zone is used |
| `ACCOUNTABLE_DB` | a SQLite file to use in place of `DATABASE_URL`. The tests always set it |

- With neither `ACCOUNTABLE_DB` nor `DATABASE_URL`, `npm run dev` and `npm run seed` use the SQLite file `backend/data/accountable.db` (git-ignored).
- `npm start` needs the first three. `npm run dev` needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. If one is missing, the command stops and names it; it never carries on without sign-in or with an unintended database.
- The frontend is built with `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` and nothing else from the settings. The backend never sends or logs `DATABASE_URL` or a token.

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
| Fonts, bundled with the app | Fontsource packages for Instrument Sans and JetBrains Mono |
| Sign-in and the session in the browser | supabase-js |
| Backend | FastAPI, Pydantic, SQLAlchemy Core, Uvicorn |
| Checking tokens | PyJWT, with its cryptography extra |
| Postgres driver | psycopg |
| Database migrations | Alembic |
| Sample data | Faker, with a fixed seed |
| Running both servers | concurrently |

Fonts are bundled through Fontsource, never loaded from Google Fonts at runtime: the app depends on Supabase and on nothing else on the internet (R3).

### Commands

| Command | Does |
|---|---|
| `npm install` | One-time setup: installs the frontend and root packages. The backend's packages are installed by `uv` on first run. |
| `npm run dev` | Starts the backend (port 8000) and the frontend (port 5173) together. The app is at http://127.0.0.1:5173. With `DATABASE_URL` set, this is the team's own data. |
| `npm run dev:local` | The same app without Supabase, for trying things out and for ui-check: a fresh SQLite database with the sample data each time, and the tests' stand-in for sign-in. It prints the made-up email and password to use. |
| `npm run build` | Builds the frontend for `npm start`. |
| `npm start` | Runs the built app the way Render does (R103), at http://127.0.0.1:8000. |
| `npm run seed` | Deletes all data and loads fresh sample data. On Postgres it refuses without a flag (R4). |
| `npm test` | Runs backend unit tests, frontend unit tests and the end-to-end tests; fails if any fail, or if unit test coverage is under 80%. |
| `npm run check` | Runs every check in turn and fails if any fails: Prettier and ESLint (recommended TypeScript, React Hooks and jsx-a11y rules) for the frontend, ruff format and ruff check for the backend, a cyclomatic complexity of at most 15 per function, tsc and ty, gitleaks, and `npm test`. Ends with a summary of each check. |
| `npm run check:quick` | The same, without the end-to-end tests. |
| `npm run format` | Fixes the formatting with Prettier and ruff. |

All scripts are plain npm scripts calling `uv run …` and Node tools, so they work on Mac, Linux and Windows. `docs/STATUS.md` documents them.

## 3. Data model: conventions

Postgres on Supabase, or SQLite, defined with SQLAlchemy Core `Table` objects. Ids are integer primary keys, except for people (`sign-in.md`). Timestamps are stored as ISO strings in the team's time zone (§1, Settings); dates as `YYYY-MM-DD`. Money is stored as integer cents to avoid rounding; the API sends and receives dollars as numbers with up to two decimals.

Deletes in R40–R42 are carried out explicitly in `rules.py` inside one transaction, not left to the database, so the rules are visible and tested. Indexes on every foreign key except `created_by` and `updated_by`, on `deals(stage, position)` and on `activities(follow_up_date, done)`.

Where Postgres and SQLite differ:

- **Links:** Postgres enforces the foreign keys and SQLite doesn't, so deletes clear or remove what points to a record before the record itself.
- **Money:** `value_cents` is a 64-bit integer, because a deal can be worth up to $1,000,000,000 and Postgres's ordinary integer stops at about $21 million in cents.
- **Order:** the two sort text differently, so lists ordered by name are put in order in Python, ignoring case.
- **Ids:** the sample data sets its own ids, so loading it also moves Postgres's id counters past them.
- **Several people at once:** SQLite makes writes wait their turn and Postgres doesn't, so changes to the board's order take a lock first (see `pipeline.md`).

## 4. API: conventions

JSON over HTTP under `/api`. Errors use FastAPI's shape: 401 without a valid token (R82), 404 for a missing record, 422 for validation errors with field details.

### Meta
- `GET /api/meta` — stages with their order, labels and usual probabilities; statuses; activity types. The frontend reads these instead of hard-coding them.

The frontend uses TanStack Query. After any change it invalidates the affected queries (the record, its lists and timelines, and the dashboard), so every screen stays in step (R67). Board moves update the cache optimistically (R73).
