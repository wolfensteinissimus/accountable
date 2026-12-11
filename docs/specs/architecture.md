# Architecture

Part of the Accountable spec; the index is in `docs/spec.md`. How the app is put together: code layout, libraries, commands, and the conventions every table and API route shares.

See also: each area's own file for its tables and routes; `testing.md` for the checks.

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
└── .github/workflows/      # CI: gitleaks, then npm run check, on every push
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

## 3. Data model: conventions

SQLite, defined with SQLAlchemy Core `Table` objects. Ids are integer primary keys. Timestamps are stored as ISO strings in local time; dates as `YYYY-MM-DD`. Money is stored as integer cents to avoid rounding; the API sends and receives dollars as numbers with up to two decimals.

Deletes in R40–R42 are carried out explicitly in `rules.py` inside one transaction, not left to the database, so the rules are visible and tested. Indexes on every foreign key, on `deals(stage, position)` and on `activities(follow_up_date, done)`.

## 4. API: conventions

JSON over HTTP under `/api`. Errors use FastAPI's shape: 404 for a missing record, 422 for validation errors with field details.

### Meta
- `GET /api/meta` — stages with their order, labels and usual probabilities; statuses; activity types. The frontend reads these instead of hard-coding them.

The frontend uses TanStack Query. After any change it invalidates the affected queries (the record, its lists and timelines, and the dashboard), so every screen stays in step (R67). Board moves update the cache optimistically (R73).
