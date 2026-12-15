# Plan: sign-in, search and a user menu

How the change in `intent.md` gets built, so the product matches the spec: `docs/spec.md` §0 and §8, and the area files `sign-in.md` (R80–R89, R110–R112), `search.md` (R90–R95), `deployment.md` (R100–R103, §9), `shell.md` (R1–R9, §5.3), `architecture.md` (§1, §3, §4), `sample-data.md` (§6), `testing.md` (§7), and the "who added it" lines in `organizations.md`, `contacts.md`, `deals.md`, `activities.md`, `dashboard.md` and `design.md` (§5.4).

The approach: lay the shared ground first (settings, packages and a stand-in for Supabase Auth that the tests sign in to), then build in three phases: sign-in and the database, then search, then the user menu. Each phase ends with `npm run check` passing, and is committed on its own. Within a phase the parts below can be built side by side.

## New dependencies, and why

The intent allows a new dependency only where this plan makes the case. Four are needed; everything else uses what the app already has.

| Package | Side | Why it can't be avoided |
|---|---|---|
| `@supabase/supabase-js` | frontend | Supabase's own client signs in with a password, stores the session, renews the token before it expires, and keeps tabs in step. Writing that by hand means copying Supabase's undocumented token-refresh protocol and its race handling. It's used for sign-in only; data still goes through `/api`. |
| `pyjwt[crypto]` | backend | Checking an ES256 or RS256 signature against a JWKS is cryptography, which must not be written by hand. PyJWT's `PyJWKClient` also fetches and caches the public keys. The `crypto` extra brings `cryptography`, which the backend's tests also use to sign their own tokens. |
| `psycopg[binary]` | backend | SQLAlchemy needs a driver to reach Postgres at all. psycopg 3 is the one SQLAlchemy recommends; the binary wheels mean no compiler on Render or on a laptop. |
| `alembic` | backend | Migrations have to run at startup on both Postgres and SQLite, bring a SQLite file from before migrations up to date with its data kept (spec §1), and use library operations rather than raw SQL. Alembic is SQLAlchemy's own migration tool and does all of this. |

Not added, because something already there does the job:

- **Reading `.env`**: Node's built-in `process.loadEnvFile()` in a small launcher script, which leaves variables already set in the environment alone. The backend only ever reads its environment. (`python-dotenv` arrives through `uvicorn[standard]`, but nothing depends on it directly.)
- **The stand-in for Supabase Auth**: `node:http` and `node:crypto` (ES256 keys, signing and JWK export are built in).
- **Serving the built frontend**: Starlette's `StaticFiles` and `FileResponse`, part of FastAPI.
- **The user menu**: `@radix-ui/react-dropdown-menu` (already a dependency), which has radio items for the theme.
- **The search box**: `cmdk` (already a dependency, behind the forms' comboboxes) with its own filtering turned off, inside a Radix Popover.
- **Time zone**: Python's `zoneinfo`.

## Files that change

The files are grouped by part. Each file belongs to exactly one part, so a different agent can build each part without two of them editing the same file. A part can have work in more than one phase: it's still the only part that touches its files.

Where one part uses another's code, the interface is fixed here first (see "Interfaces between the parts" below), so neither part waits for the other's file.

### Part 1: settings, packages and serving

The app's skeleton: settings, packages, the commands, the FastAPI app itself, and Render.

| File | Change |
|---|---|
| `pyproject.toml`, `uv.lock` | Add `alembic`, `psycopg[binary]` and `pyjwt[crypto]`. The description no longer says "for one person, running locally". |
| `package.json`, `package-lock.json` | `@supabase/supabase-js` in the frontend workspace (through `npm install -w frontend`). Scripts: `dev` and `seed` load `.env` through `scripts/env.mjs`; new `dev:local`, `build` and `start`; `test:*` run with a clean environment (see `scripts/env.mjs`). New description. |
| `frontend/package.json` | The `@supabase/supabase-js` dependency (written by the install above). |
| `scripts/env.mjs` (new) | Loads `.env` at the repo root with `process.loadEnvFile()` (a variable already set wins), checks the settings a command needs and stops with the missing one's name (§1), then runs the command. With `--clean` it instead removes `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `ACCOUNTABLE_DB` from the environment and doesn't read `.env`, so the tests never see real settings. |
| `scripts/dev-local.mjs` (new) | `npm run dev:local`: a fresh SQLite file under `e2e/.data/`, the stand-in for sign-in, the backend and the frontend together, all pointed at the stand-in. Prints the made-up email and password. |
| `.env.example` (new) | The five settings with placeholder values and a line on where each comes from in Supabase. Already allowed by `.gitignore`. |
| `backend/accountable/config.py` | The settings in one place: `database_url()` (turns Supabase's `postgresql://` into `postgresql+psycopg://`), `supabase_url()` (must be `https`, or `http://127.0.0.1` for the stand-in), `sqlite_path()`, `timezone()` and `require(*names)`. `now()` uses `ACCOUNTABLE_TIMEZONE` through `zoneinfo`; freezing and `ACCOUNTABLE_TODAY` work as now. |
| `backend/accountable/main.py` | Startup calls `db.startup(engine)` (Part 2) before the app answers. Host check adds `RENDER_EXTERNAL_HOSTNAME` when set. Turns off `/docs`, `/redoc` and `/openapi.json` (R82). Includes the routers: `me` in Phase 1, `search` in Phase 2. When `frontend/dist` exists, serves it (§9): `/assets` with a year's cache, `index.html` with `no-cache` for any other address outside `/api`, 404 for a missing asset and for an unknown `/api` address. |
| `frontend/vite.config.ts` | `define` puts `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, and nothing else from the environment, into the build as `import.meta.env.SUPABASE_URL` and `…_PUBLISHABLE_KEY`. Build output to `frontend/dist`. |
| `render.yaml` (new) | One `free` web service, `runtime: python`: build command installs with `uv sync` and `npm ci` and runs `npm run build`; start command `npm start`; health check `/`; `ACCOUNTABLE_TIMEZONE` and the Node and Python versions set; `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` with `sync: false` (R101). |
| `backend/accountable/tests/test_config.py` | Settings: each missing one is named; the `postgresql://` rewrite; `http` refused except on 127.0.0.1; the time zone; `ACCOUNTABLE_TODAY` as before. |
| `backend/accountable/tests/test_hosts.py` | The Render host is accepted when `RENDER_EXTERNAL_HOSTNAME` names it, others refused. |
| `backend/accountable/tests/test_serving.py` (new) | Against a tiny fake `dist` in a temp folder: pages and refreshes get `index.html`, assets get their cache header, missing assets and unknown `/api` addresses get 404; `/docs` is gone. |
| `scripts/env.test.mjs` (new) | `node --test`: `.env` loading, an environment variable winning, a missing setting named, `--clean` removing all four. Run by `npm run check` (added to `scripts/check.mjs`). |
| `scripts/check.mjs` | Runs `scripts/env.test.mjs`. |

### Part 2: database and records

Postgres alongside SQLite, migrations, the sample data, and recording who added and changed each record.

| File | Change |
|---|---|
| `backend/accountable/db.py` | Adds the `people` table, and `created_by` and `updated_by` (text, FK → `people.id`, nullable, no index) on the four record tables; `value_cents` becomes `BigInteger`. `make_engine()` takes a URL: SQLite as now, or Postgres with a small pool and `schema_translate_map={None: "accountable"}`, so the tables live in the `accountable` schema while the same `Table` objects serve SQLite. `startup(engine)`: on Postgres take `pg_advisory_lock`, run the migrations, seed if the database had no Accountable tables, release. `board_lock(conn)`: `pg_advisory_xact_lock` on Postgres, nothing on SQLite. All through `func.…` expressions, no SQL strings. |
| `backend/accountable/migrations/` (new: `env.py`, `script.py.mako`, `versions/0001_mvp.py`, `versions/0002_people.py`) | `0001` creates the four MVP tables as they are today (with `value_cents` as a 64-bit integer). `0002` adds `people` and the four pairs of `created_by`/`updated_by`, in Alembic's batch mode so it works on SQLite. `env.py` runs on the app's own engine, keeps the version table in the `accountable` schema on Postgres and creates the schema if needed. A SQLite file with the MVP tables and no version table is stamped at `0001` first, then upgraded, so its data is kept. Configured in code, so there's no `alembic.ini` at the root. |
| `backend/accountable/seed.py` | Works on either database. On Postgres it refuses without `--replace-team-data`, says why, and exits before it connects (R4). Drop and recreate goes through the migrations. After loading on Postgres, moves each id sequence past the sample ids (`setval`). Sample rows have empty `created_by`/`updated_by`. Prints as now. |
| `backend/accountable/rules.py` | Every insert and update takes the person: sets `created_by` on insert and `updated_by` wherever it sets `updated_at`; stage and status entries and the contact promoted by R31 get the person whose change caused them (R88). Anything that changes the board's order calls `db.board_lock(conn)` first. |
| `backend/accountable/repo.py` | Every record and activity it returns has `created_by` and `updated_by` as names ready to show, through one left join on `people` and `people.display_name()` (Part 3); empty means "Sample data". Lists sorted by name are put in order in Python with `str.casefold()` (spec §3: the two databases sort text differently). |
| `backend/accountable/schemas.py` | `created_by` and `updated_by` on the output models. Nothing in the input models can carry a person. |
| `backend/accountable/dashboard.py` | Recent activity carries `created_by`. Any name ordering moves to Python. |
| `backend/accountable/routers/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `dashboard.py` | Each route takes `me: CurrentPerson` (Part 3) and passes `me.id` to the writes in `rules.py` and the inserts here. `dashboard.py`'s route takes it too, only so it refuses without a token. |
| `backend/accountable/routers/meta.py` | Takes `CurrentPerson`, so it refuses without a token (R82). |
| `backend/accountable/tests/test_who_added.py` (new) | R88 (see Proof). |
| `backend/accountable/tests/test_migrations.py` (new) | New database; MVP SQLite file kept; startup seeds only an empty database. |
| `backend/accountable/tests/test_db.py`, `test_seed.py`, `test_seed_command.py`, `test_move.py`, `test_organizations.py`, `test_contacts.py`, `test_deals.py`, `test_activities.py`, `test_deletes.py`, `test_timelines.py`, `test_stage_rule.py`, `test_dashboard.py`, `test_meta.py` | Follow the new shapes (names on records, a person on writes); the seed command's Postgres refusal; `value_cents` above $21 million. Their existing assertions stay. |

### Part 3: sign-in on the backend

Checking the token, and people.

| File | Change |
|---|---|
| `backend/accountable/auth.py` (new) | `CurrentPerson`: a FastAPI dependency that reads `Authorization: Bearer …`, checks the token (R82, R83, `sign-in.md` §4) and returns `Person(id, email)`. It records the person in `people` (insert, or update the email if it changed) inside the request's own transaction. Keys come from a `PyJWKClient` on `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`, kept for the process, refetched for an unknown key at most once a minute. Only ES256 and RS256; issuer, audience `authenticated`, expiry, `sub` and `email` required. 401 for a bad token, 503 if the keys can't be fetched. The key source can be replaced in tests. |
| `backend/accountable/people.py` (new) | `display_name(email)`, `initials(name)` and `upsert(conn, person)`, the one place names come from (R87). `display_name(None)` is "Sample data". |
| `backend/accountable/routers/me.py` (new) | `GET /api/me` → `{name, email}`. |
| `backend/accountable/tests/conftest.py` | One ES256 key pair per test session; the backend's key source is pointed at its public half. `client` sends a token for a test person by default; `Api` gains `as_person(email)`; `anon_client` sends none. A migrated template database is built once per session and copied for each test (see Risks: quick tests). |
| `backend/accountable/tests/tokens.py` (new) | Makes tokens for the tests: valid, expired, wrong key, wrong issuer, wrong audience, no email, HS256. |
| `backend/accountable/tests/test_auth.py` (new) | R82, R83 and the 401/503 cases, including the walk over every route. |
| `backend/accountable/tests/test_people.py` (new) | R87 and `GET /api/me`. |

### Part 4: search on the backend

| File | Change |
|---|---|
| `backend/accountable/search.py` (new) | `search(conn, text)`: reads the three record types' names (and the few fields each result shows) through SQLAlchemy Core, matches with `str.casefold()` in Python, orders names that start with the text first, then the rest, each alphabetically by casefolded name, then by id, and returns up to 5 per group with `more` (R90–R92, `search.md` §4). |
| `backend/accountable/routers/search.py` (new) | `GET /api/search?q=`, with `CurrentPerson`. |
| `backend/accountable/tests/test_search.py` (new) | R90–R93. |

### Part 5: sign-in on the frontend

| File | Change |
|---|---|
| `frontend/src/auth/supabase.ts` (new) | The one Supabase client, made from the two built-in settings, with the session kept in `localStorage` and renewed by itself. |
| `frontend/src/auth/session.tsx` (new) | `SessionProvider` and `useSession()`: `checking`, `signedOut` (with an optional reason) or `signedIn` (with the token). Listens for Supabase's auth events, so a sign-out in one tab reaches the others. `signOut()` uses Supabase's `local` scope, so it works offline and leaves other devices signed in, then clears the query cache (R85). `useMe()` reads `GET /api/me`. |
| `frontend/src/auth/SignIn.tsx`, `SignIn.css` (new) | The sign-in screen (`sign-in.md` §5.5), with the three messages of R81 and "Your session has ended. Sign in again." (R84). |
| `frontend/src/auth/AuthGate.tsx` (new) | Shows only the page background while checking, the sign-in screen when signed out (at whatever address was asked for, R80), and the app when signed in. |
| `frontend/src/api/client.ts` | Adds the current token to every request. A 401 ends the session with the "session has ended" reason (R84). |
| `frontend/src/main.tsx` | Wraps the app in `SessionProvider` and `AuthGate`. The query client refetches on window focus (R111). |
| `frontend/src/auth/*.test.tsx`, `frontend/src/api/client.test.ts` (new) | See Proof. Supabase's client is replaced with a fake in these tests. |
| `e2e/sign-in.spec.ts` (new) | R80–R85. |

### Part 6: who added it, on the frontend

| File | Change |
|---|---|
| `frontend/src/api/types.ts` | `created_by` and `updated_by` on organizations, contacts, deals, activities and recent activity. |
| `frontend/src/components/AddedBy.tsx` (new) | "Added by Priya Shah, 12 Mar 2026", and "Last changed by Tom Reed, 14 Mar 2026" when it has been changed since it was added. |
| `frontend/src/pages/OrganizationPage.tsx`, `ContactPage.tsx`, `DealPage.tsx` | `AddedBy` in the details panel (R89). |
| `frontend/src/components/Timeline.tsx` | "by Priya Shah" on each entry (§5.4). |
| `frontend/src/pages/dashboard/RecentActivity.tsx` | Who added each entry (R66). |
| `frontend/src/test/fixtures.ts` | The new fields in the sample records the unit tests use. |
| `frontend/src/components/AddedBy.test.tsx` (new), `Timeline.test.tsx`, `pages/DetailPages.test.tsx`, `pages/dashboard/Dashboard.test.tsx` | See Proof. |
| `e2e/who-added.spec.ts` (new) | R89. |

### Part 7: the shell and the top bar

| File | Change |
|---|---|
| `frontend/src/App.tsx` | Renders `TopBar` above the routes. |
| `frontend/src/components/TopBar.tsx` (new) | The 40 px row (§5.3): `Search` on the left from Phase 2, `UserMenu` at the right end from Phase 3. |
| `frontend/src/theme/global.css` | The top bar's layout, at full width and below 860 px; the page header 24 px under it; the `.mode-toggle` rules removed in Phase 3. Other parts keep their styles in their own CSS files. |
| `frontend/src/components/TopBar.test.tsx` (new) | It renders its two slots. |
| `e2e/layout.spec.ts` | The top bar at 1280 px, 1024 px and below 860 px, with nothing overflowing. |
| `e2e/light-screenshots.spec.ts`, its `-snapshots/` folder | New Mac and Linux baselines in each phase that changes light mode on purpose (R9), checked by eye. The masked area moves from the rail's foot to the user menu's button, whose initials depend on who's signed in. |

### Part 8: search on the frontend

| File | Change |
|---|---|
| `frontend/src/api/search.ts` (new) | `SearchResults` types and `useSearch(text)`: waits for a 200 ms pause, sends nothing under 2 characters after trimming, and never lets an older answer replace a newer one (TanStack Query keyed on the text, with `placeholderData` kept only for the same text). |
| `frontend/src/components/Search.tsx`, `Search.css` (new) | The box and its results (`search.md` §5.5): cmdk with filtering off, in a Radix Popover; groups, "See all in Contacts" (opens `/contacts?q=…`, the table's own search parameter), the empty and error messages, and the result count announced (R90–R95). |
| `frontend/src/components/Search.test.tsx`, `frontend/src/api/search.test.ts` (new) | See Proof. |
| `e2e/search.spec.ts` (new) | R90–R94. |

### Part 9: the user menu and the theme

| File | Change |
|---|---|
| `frontend/src/theme/mode.ts` | The choice becomes `light`, `dark` or `system` and the mode in force is worked out from it. `system` follows `matchMedia('(prefers-color-scheme: dark)')` and its changes while the app is open. A missing or unrecognised value means System; stored `light` and `dark` are kept (R7, R8). |
| `frontend/index.html` | The inline script does the same before the first paint: `dark`, or `system` (or no value) on a dark device, sets `data-theme="dark"`. |
| `frontend/src/components/UserMenu.tsx`, `UserMenu.css` (new) | The initials button and the menu (`sign-in.md` §5.5): name and email from `useMe()`, Light, Dark and System as Radix radio items that leave the menu open, and Sign out. |
| `frontend/src/components/Rail.tsx` | No longer renders the toggle. |
| `frontend/src/components/ModeToggle.tsx`, `ModeToggle.test.tsx` | Deleted. |
| `frontend/src/theme/mode.test.ts`, `frontend/src/components/Rail.test.tsx`, `frontend/src/components/UserMenu.test.tsx` (new) | See Proof. |
| `e2e/dark-mode.spec.ts` → `e2e/theme.spec.ts` | Chooses the theme from the menu, including System (R7, R8). |

### Part 10: the test harness

| File | Change |
|---|---|
| `e2e/auth-standin.ts` (new) | The stand-in for Supabase Auth (`testing.md` §7), run with Node on 127.0.0.1: the password and refresh-token grants under `/auth/v1/token`, `/auth/v1/logout`, `/auth/v1/user`, and the public key at `/auth/v1/.well-known/jwks.json`. ES256 tokens with Supabase's claims (`sub`, `email`, `aud: authenticated`, `iss`, `exp`). Made-up people at `example.com` with one made-up password, printed by `dev:local`. A wrong password gives Supabase's own error shape. |
| `e2e/auth.setup.ts` (new) | Signs in once through the screen and saves the browser's storage, so the other specs start signed in. |
| `playwright.config.ts` | Starts the stand-in as a third web server; gives the backend and frontend its address as `SUPABASE_URL` and a made-up publishable key; adds the `auth.setup` project before the others and `storageState` for them; runs from a clean environment, never `.env`. |
| `e2e/fixtures.ts` | The external-request guard still fails on anything outside 127.0.0.1 and localhost, which the stand-in is. Allows the browser's own console line for an expected 401. |
| `e2e/helpers.ts` | `signInAs(page, email)` and `signedOut(page)`, for the specs that need another person or none. |
| `e2e/offline.spec.ts` | Nothing is loaded from the internet, with the stand-in in Supabase's place. |
| `e2e/smoke.spec.ts` and the other existing specs | Only what the sign-in needs, through the fixtures; their steps don't change. |

### Docs

| File | Change |
|---|---|
| `docs/TECH_STACK.md` | Postgres on Supabase, Supabase Auth, Render, migrations; SQLite for the tests and `dev:local`. |
| `docs/STATUS.md` | Each phase as it's done, and how to run the app: `.env`, `npm run dev`, `npm run dev:local`, `npm run build` and `npm start`, and setting up Supabase (session pooler string, sign-ups and anonymous sign-ins off, adding people). |
| `docs/spec.md`, `docs/specs/*` | Already describe the change. Updated again only if building it turns up something they got wrong. |

### Interfaces between the parts

Fixed before Phase 1 starts, so the parts can be built at the same time:

- `config.database_url() -> str | None`, `config.sqlite_path() -> Path`, `config.supabase_url() -> str`, `config.require(*names)` (Part 1, used by 2 and 3).
- `db.make_engine(url) -> Engine`, `db.startup(engine) -> None`, `db.board_lock(conn) -> None`, the `people` table (Part 2, used by 1 and 3).
- `auth.CurrentPerson` (an `Annotated[Person, Depends(...)]`), `Person(id: str, email: str)` (Part 3, used by 2 and 4).
- `people.display_name(email: str | None) -> str` (Part 3, used by 2).
- `useSession()`, `useMe()`, `signOut()` from `frontend/src/auth/session.tsx` (Part 5, used by 9).
- `<Search />` and `<UserMenu />` with no props (Parts 8 and 9, used by 7).
- The tests' person: `alex.rivera@example.com`, "Alex Rivera", "AR", the same in the backend's tests and the stand-in.

## Order of work

### Phase 0: the shared ground

Nothing visible changes. Parts 1 and 10 first, because the others build on them.

1. Part 1: the packages, `config.py`'s settings, `scripts/env.mjs` and the test scripts' clean environment. `.env.example`.
2. Part 10: the stand-in for Supabase Auth, with a short check that it signs in, renews and publishes its key.
3. Part 3: `tests/conftest.py` and `tests/tokens.py`, with signing ready but not yet required by the app.
4. Each part that provides an interface above writes it as a stub in its own file, with a `TODO(phase 1)`, so the parts that import it can start at once.
5. `npm run check` passes. Commit.

### Phase 1: sign-in and the database

Parts 1, 2, 3, 5, 6 and 10 in parallel, then put together.

1. **Part 2**: migrations `0001` and `0002`, the engine for both databases, `startup()` with its lock, the seed on either database, `board_lock()`, and `created_by`/`updated_by` through `rules.py`, `repo.py` and the routers. `test_migrations.py`, `test_who_added.py`, and the existing tests updated.
2. **Part 3**: `auth.py`, `people.py`, `/api/me`, and the route walk in `test_auth.py`.
3. **Part 1**: `main.py` wires `startup()`, `me`, the docs pages off and the Render host; serving the built frontend; `build` and `start`; `render.yaml`.
4. **Part 5**: the Supabase client, the session, the sign-in screen, the gate, the token on every request, refetch on focus. No sign-out button yet: it arrives with the menu in Phase 3, and nothing is deployed before then.
5. **Part 6**: "Added by" on the detail pages, the timeline and recent activity.
6. **Part 10**: the setup project, storage state, `dev:local`; the existing specs pass signed in.
7. **Part 7**: new light-mode baselines for the who-added lines (Mac locally, Linux from CI's report), checked by eye.
8. **By hand, against a real Supabase project** (spec §7): start on an empty database and see the sample data; add, edit, move and delete each kind of record; sign in as two people and see each other's names; `npm run seed` refuses; start two instances at once and see one migrate.
9. `npm run check` passes. Update `docs/STATUS.md` and `docs/TECH_STACK.md`. Commit.

### Phase 2: search

Parts 4, 7 and 8 in parallel.

1. **Part 4**: `search.py`, the route, `test_search.py`. **Part 1** adds the router to `main.py`.
2. **Part 8**: `useSearch()` and `<Search />`, with their unit tests and `search.spec.ts`.
3. **Part 7**: the top bar with search on the left; layout at every width; new light-mode baselines, checked by eye.
4. By hand against Supabase: search for an accented name and a name with `%` in it, in the wrong case, and get the same results as on SQLite.
5. `npm run check` passes. Update `docs/STATUS.md`. Commit.

### Phase 3: the user menu

Parts 7 and 9 in parallel, then the finish.

1. **Part 9**: three-way `mode.ts` and the inline script; `<UserMenu />` with the theme and sign-out; the rail toggle removed; `theme.spec.ts`.
2. **Part 5**: `sign-in.spec.ts` gains signing out, in two tabs.
3. **Part 7**: the menu's button at the top bar's right end; the old toggle's CSS removed; new light-mode baselines, checked by eye.
4. `npm run build` and `npm start` with the real settings: sign in against Supabase at http://127.0.0.1:8000, refresh a deep link, and use every section (R103).
5. Use every section and action this change touches in a real browser, in both modes, with the console open and empty (spec §7).
6. `npm run check` passes. Update `docs/STATUS.md`. Commit.
7. After the review and its fixes: create the Render service from `render.yaml`, enter the three settings, deploy, sign in at the `onrender.com` address (R100–R102).

## Risks

- **Unit tests must each run in under a second.** Running Alembic for every test's fresh database, generating keys or fetching a JWKS per test would break the limit on CI's slow machines. Mitigations: one migrated template database per session, copied per test; one key pair per session; the key source replaced in memory, never fetched over HTTP. `pytest --durations=10` is checked at the end of each phase, and any test near the limit is split.
- **The tests could reach Supabase by accident.** `.env` holds real settings on this computer. `scripts/env.mjs --clean` strips them from every test command, Playwright and the backend's tests set their own, and a backend test fails if `SUPABASE_URL` points anywhere but 127.0.0.1 while tests run. Success criterion 1 is checked twice: with the real `.env` in place, and with it moved away.
- **The stand-in could drift from Supabase.** It copies only the endpoints supabase-js calls today, so a supabase-js upgrade could call something it doesn't have. The lockfile pins the version; the by-hand checks in Phases 1 and 3 sign in against real Supabase; the stand-in returns 404 loudly for anything it doesn't know, which fails the console check.
- **SQLite and Postgres can disagree** on sorting, case, foreign keys, integer size, id sequences and locking (spec §3). The automated tests run on SQLite only. Each difference has a named fix in Part 2, and the by-hand list in Phase 1 exercises each one on Postgres before the phase is done.
- **Alembic on SQLite.** Adding columns with foreign keys needs batch mode, which rebuilds the table; a bug there could lose a local file's data. `test_migrations.py` loads a copy of an MVP-era database, upgrades it, and compares every row.
- **Locks through Supabase's pooler.** Advisory locks only hold in the session pooler (port 5432), not the transaction pooler (6543). `config.database_url()` refuses port 6543 with a message saying which string to copy.
- **Two starts at once on Render.** A deploy can briefly run the old and new versions together. The advisory lock in `startup()` means only one migrates or seeds; the other waits, then finds nothing to do.
- **Key refetching.** PyJWT's `PyJWKClient` refetches for an unknown key after its own cooldown, which defaults to 30 s; the spec says at most once a minute. The cooldown is set to 60 s, confirmed against the installed version when Part 3 is built. A refetch that fails gives 503, never 401.
- **Sign-out when Supabase can't be reached.** supabase-js's default sign-out scope is global and keeps the session when offline. Part 5 uses the `local` scope, which removes the session first and so always signs this browser out (R85), leaving other devices signed in.
- **Light-mode screenshots change in all three phases.** The who-added lines, then the top bar and search, then the menu's button. R9 allows this only where the spec says so, which it does. Each phase takes new Mac baselines locally and Linux ones from CI's report, and they're checked by eye before they're committed, which costs a CI round per phase.
- **Time zone on Render.** Render's servers run in UTC. Without `ACCOUNTABLE_TIMEZONE` "today" would change at the wrong hour, so `render.yaml` sets it. `zoneinfo` needs the system's time zone data, which Render's Python image has; if it doesn't, the app stops at startup and names the setting, rather than using UTC quietly.
- **The publishable key lets anyone make an account** if sign-ups are on in Supabase (R86). The app can't check this setting. `docs/STATUS.md`'s setup steps say to turn off sign-ups and anonymous sign-ins, and the Phase 1 by-hand list tries to sign up with the key and expects a refusal.
- **Free plans sleep.** Render's first visit after 15 minutes waits about a minute; Supabase pauses after a week of little use (§9). Nothing in the code can fix this; `docs/STATUS.md` says what to expect and how to resume Supabase.
- **Open points from the spec**, built as written unless the product owner says otherwise: the dashboard's "Find a contact" button stays beside the new search box; records in a local file from before sign-in show "Sample data"; a `+` part of an email is left out of the name.
- **Tokens in logs.** Uvicorn's access log doesn't record headers, and the app never logs `Authorization` or `DATABASE_URL`. A backend test makes a failing request and checks neither the token nor the connection string appears in captured logs.

## Proof

Requirement numbers refer to the spec. Every unit test runs in under a second.

### Unit tests

**Backend (pytest)**

- **Settings** (`test_config.py`, §1)
  - With each of `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` missing where it's required, startup stops and names it.
  - `postgresql://…` becomes `postgresql+psycopg://…`; port 6543 is refused with the session pooler message.
  - `SUPABASE_URL` over `http` is refused, except on 127.0.0.1.
  - `ACCOUNTABLE_TIMEZONE=Pacific/Auckland` decides "today" when UTC is still on the previous day; an unknown zone stops the app.
  - `ACCOUNTABLE_TODAY` and `config.freeze()` work as before.
- **Hosts** (`test_hosts.py`): 127.0.0.1 and localhost accepted; the `RENDER_EXTERNAL_HOSTNAME` host accepted only when set; any other host refused.
- **Serving the built app** (`test_serving.py`, R100, §9)
  - `/`, `/deals/12` and `/contacts?q=a` give `index.html` with `Cache-Control: no-cache`, signed out.
  - A file under `/assets/` comes with a year's cache; a missing one gives 404, not the page.
  - An unknown `/api/…` address gives 404 when signed in and 401 when not.
  - `/docs`, `/redoc` and `/openapi.json` give the page or 404, never the API's description.
  - `DATABASE_URL` is never in any served file.
- **Sign-in** (`test_auth.py`, R82, R83)
  - Walks the app's own list of routes under `/api` and calls each with: no token, an expired one, one signed by another key, one with the wrong issuer, the wrong audience, no email, and one using HS256. Every call gives 401 and no data. A route added later is covered without changing the test.
  - A valid token for each route succeeds.
  - A body or query with `created_by`, `person` or `user_id` doesn't change who is recorded.
  - Keys that can't be fetched give 503; a token naming an unknown key triggers one refetch, and a second within a minute doesn't.
  - The token and `DATABASE_URL` don't appear in captured logs.
- **People** (`test_people.py`, R87)
  - `priya.shah@acme.com` → "Priya Shah", "PS"; `tom_reed@x.io` and `tom-reed@x.io` → "Tom Reed"; `priya@acme.com` → "priya", "P"; `priya.shah+crm@acme.com` → "Priya Shah"; no email → "Sample data".
  - A person is added on their first request, and their email is updated when the token's changes.
  - `GET /api/me` gives the signed-in person's name and email.
- **Who added it** (`test_who_added.py`, R88)
  - Adding each kind of record sets both fields to the person; editing as another sets `updated_by` only.
  - A stage change by Tom records Tom on the stage entry and, when the deal is won, on the contact's status entry and as the contact's `updated_by`.
  - Moving a deal on the board records the mover as `updated_by`.
  - Sample data returns "Sample data" for both.
  - Someone no longer in Supabase keeps their name on their records.
- **Migrations and startup** (`test_migrations.py`, §1, R102)
  - An empty SQLite file is migrated to the latest version and seeded.
  - A copy of an MVP-era file, with no version table and made-up rows, is upgraded with every row kept and the new columns empty.
  - A migrated database that's been emptied isn't seeded again.
  - A migration that fails leaves the database as it was and stops startup.
- **Seed** (`test_seed.py`, `test_seed_command.py`, R4, §6)
  - Counts and mix as before; empty `created_by` and `updated_by` throughout.
  - With a Postgres `DATABASE_URL` and no flag it prints why it refuses, exits non-zero and never connects (the engine factory is replaced with one that fails the test if called).
  - On SQLite it restores exactly the sample data, as before.
- **Search** (`test_search.py`, R90–R93)
  - "acme" finds "Acme Ltd", "The ACME group" and a contact and a deal at Acme; "ÉLAN" finds "élan"; " acme " finds the same as "acme".
  - `%` and `_` match only themselves.
  - Names starting with the text come first, then the rest, each alphabetically; at most 5 per group, with `more` set when there are others.
  - One character, or two spaces, gives empty groups.
  - A deal result has its stage and organization name; a contact its organization; an organization its industry.
- **Everything else as before**: the existing CRUD, stage rule, board order, deletes, timelines and dashboard tests, now signed in, and `value_cents` holding $1,000,000,000.

**Frontend (Vitest)**

- **Session** (`auth/session.test.tsx`, R84, R85)
  - Starts as `checking`, then `signedIn` with a saved session or `signedOut` without one.
  - A sign-out event from another tab moves to `signedOut`.
  - `signOut()` uses the local scope, clears the query cache, and still signs out when the fake Supabase client fails with a network error.
- **API client** (`api/client.test.ts`, R83, R84): every request carries `Authorization: Bearer` with the current token; a 401 ends the session with "Your session has ended. Sign in again."
- **Sign-in screen** (`auth/SignIn.test.tsx`, R80, R81, §5.5)
  - The fields have labels and `autocomplete` values `email` and `current-password`; Enter submits.
  - While checking, the button is disabled and reads "Signing in…".
  - Wrong credentials, too many tries and no connection each show their message in an alert, and the email stays filled in.
- **Gate** (`auth/AuthGate.test.tsx`, R80): shows only the background while checking, the sign-in screen at `/deals/12` when signed out, then the deal page after signing in, at the same address.
- **Who added it** (`AddedBy.test.tsx`, `Timeline.test.tsx`, `DetailPages.test.tsx`, `Dashboard.test.tsx`, R89)
  - "Added by Priya Shah, 12 Mar 2026"; the "Last changed" line only when the record has been changed by someone after it was added; "Sample data" where there's no name.
  - Each timeline entry and each recent activity shows "by …".
- **Search** (`api/search.test.ts`, `Search.test.tsx`, R90–R95)
  - Nothing is sent for one character; one request after a 200 ms pause however fast the typing.
  - A slow answer to "ac" arriving after the answer to "acm" doesn't replace it.
  - Groups in order with headings, empty groups hidden, "See all in Contacts" when `more` is set, opening `/contacts?q=acme`.
  - Down and up arrows move, Enter opens the highlighted result, the first result is highlighted, Escape closes and keeps the text; choosing a result clears the box.
  - "Nothing found for “acme”." and the error message.
  - The box is named "Search Accountable", follows the combobox pattern, and announces the number of results.
- **Theme** (`theme/mode.test.ts`, R7, R8)
  - No stored value means System; an unrecognised one means System; stored `light` and `dark` are kept.
  - System sets dark when the (faked) device is dark and follows it when it changes; Light and Dark ignore the device.
  - The choice is stored under `accountable-theme`; if storage throws, the theme still changes for the visit.
- **User menu** (`UserMenu.test.tsx`, `sign-in.md` §5.5)
  - The button shows "AR" and is named "Your account, Alex Rivera".
  - The menu shows the name and email, three theme choices with the current one checked, and Sign out.
  - Choosing a theme applies it and leaves the menu open; Sign out calls `signOut()`.
  - Enter or Space opens it, arrows move, Escape closes and puts focus back on the button.
- **Rail and top bar** (`Rail.test.tsx`, `TopBar.test.tsx`): the rail has its five links and no theme button; the top bar renders the search box and the menu button.
- **As before**: contrast in both modes, no raw colors outside `tokens.css`, formatting, forms, tables, the board.

**Scripts (`node --test`)**

- `scripts/env.test.mjs`: `.env` is read; a variable already set wins; a missing required setting is named and the command doesn't run; `--clean` removes the four settings and ignores `.env`.

### End-to-end tests (Playwright)

Run against the stand-in for Supabase Auth, on SQLite, with no internet and no real settings.

1. **Signed out** (`sign-in.spec.ts`, R80, R82): open `/`, `/pipeline`, `/deals`, `/deals/1`, `/contacts`, `/contacts/1`, `/organizations` and `/organizations/1` signed out, and see only the sign-in screen; `/api/meta` and `/api/deals` answer 401 from the browser.
2. **Signing in** (R81): a wrong password shows the message and keeps the email; the right one lands on the page that was asked for.
3. **Staying signed in and the session ending** (R84): reload and stay signed in; revoke the session in the stand-in, act, and see "Your session has ended. Sign in again."
4. **Signing out** (R85): sign out from the menu with two tabs open; both show the sign-in screen; signing in as someone else shows nothing from before.
5. **Who added it** (`who-added.spec.ts`, R88, R89): as Alex, add an organization, a contact and a deal and log an activity; see "Added by Alex Rivera" on each page and "by Alex Rivera" on the timeline and the dashboard's recent activity; as Sam, edit the deal and see "Last changed by Sam Okafor"; a sample record shows "Sample data".
6. **Working together** (R110, R111): Alex and Sam in two browser contexts; Sam adds a contact; Alex brings the window back into focus and sees it in the table.
7. **Search** (`search.spec.ts`, R90–R94): search for part of an organization's, a contact's and a deal's name in the wrong case and open each one, by mouse and by keyboard; "See all in Contacts" opens the table with the text in its search box.
8. **Theme** (`theme.spec.ts`, R7, R8): with no saved choice and a dark device, the app is dark and the menu shows System checked; switch the device to light and the page follows; choose Dark, reload and find dark from the first paint; a saved `light` from before is kept; the sign-in screen follows the theme.
9. **Everything as before**, now signed in: the journey from a new lead to a won deal, tables, forms, deletes, the board by mouse and keyboard, activities and follow-ups, the dashboard.
10. **Layout** (`layout.spec.ts`): the top bar, search box and menu button at 1280 px, 1024 px and below 860 px, with nothing overflowing.
11. **Offline** (`offline.spec.ts`, R3): nothing is requested from outside 127.0.0.1, with the stand-in in Supabase's place, and the bundled fonts are used.
12. **Light mode** (`light-screenshots.spec.ts`, R9): the dashboard, the pipeline, the Contacts table, a deal page and the "Add deal" dialog match the baselines approved in this change.
13. **Console**: any console error or warning fails the test it happens in.

### By hand

The automated tests never touch Supabase, so these are done before the phase they belong to is called done (spec §7). The step-by-step list is in `by-hand.md`.

- **Phase 1, Postgres**: a first start on an empty Supabase database loads the sample data into the `accountable` schema; add, edit, move and delete each kind of record; two people see each other's names; `npm run seed` refuses and leaves the data as it was, and `-- --replace-team-data` resets it; two starts at once, one migrates; signing up with the publishable key is refused.
- **Phase 2, Postgres**: search with accents, `%` and mixed case gives the same results as on SQLite.
- **Phase 3, the built app** (R103): `npm run build` and `npm start` with the real settings; sign in at http://127.0.0.1:8000; refresh `/deals/12`; use every section in both modes with the console open and empty.
- **After the review, Render** (R100–R102): the service from `render.yaml`, signed in at its `onrender.com` address.
