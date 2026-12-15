# Testing

Part of the Accountable spec; the index is in `docs/spec.md`. What the tests cover and how they run.

See also: `architecture.md` (§1) for the commands and settings; `sign-in.md` for what's being stood in for.

## 7. Testing

`npm test` runs all three suites and fails if any fail. Tests use their own SQLite databases (`ACCOUNTABLE_DB` pointing at a temporary file), so your data is never touched. The end-to-end servers also run on a fixed date (`ACCOUNTABLE_TODAY=YYYY-MM-DD`, which the backend uses as "today" and for the sample data's dates; without it the real date is used), and each test page's clock is fixed to the same day, so screenshots compare the same data on any day.

**Never Supabase.** The test commands set every setting themselves and ignore what's in `.env` or the shell, so `npm run check` gives the same result with or without the real settings, and CI needs no secrets. Nothing in the app skips sign-in for a test. Instead:
- The backend's unit tests sign their own tokens with a key made for the run, and give the backend its public half.
- The end-to-end tests, `npm run dev:local` and ui-check use a small stand-in for Supabase Auth, in `e2e/`, that runs on 127.0.0.1. It signs in made-up people, such as alex.rivera@example.com, issues and renews tokens, and publishes its public key where Supabase would. The app is pointed at it with `SUPABASE_URL` and runs the same code as in real use. It isn't part of the built app.

**Quick unit tests.** Every unit test, on either side, runs in under a second on the developer's computer, because CI's machines are much slower. A test that can't is split or made lighter. CI doesn't enforce the limit on itself.

**Postgres.** The automated tests run on SQLite only. What differs on Postgres (§3) is checked by hand against Supabase before a change that touches the database is called done: a first start on an empty database, adding, editing, moving and deleting each kind of record, search, and the refusal of `npm run seed`.

Unit test coverage is at least 80% on each side: the backend's line and branch coverage together (pytest-cov), and each of the frontend's statements, branches, functions and lines (Vitest with v8). The frontend's entry point (`main.tsx`), test helpers and type declarations are not counted.

`npm run check` adds the static checks. Its secrets step scans every commit on every branch, then the files git sees in the working tree, tracked or not. Git-ignored files, such as the `.env` that holds your own keys, aren't scanned there; a `.env` that was ever committed is found by the history scan.

**Backend (pytest)**, against a temporary database through FastAPI's test client:
- CRUD and validation for each record type (R20–R24).
- Stage rule R31–R34 from both `PUT` and `move`: probability reset, timeline entry on deal and contact, close date set to today, contact promoted on Won and never demoted, hand-set probability kept until the stage changes.
- Board ordering: moves within and across columns produce dense, correct positions.
- Deletes R40–R42 and the delete-impact counts.
- Timelines R52, including the organization's merged timeline without duplicates.
- Dashboard figures R60–R66 against a small hand-made dataset with known answers, including month boundaries and the 7-day window.
- Seed: counts and the mix described in §6; on a Postgres address it refuses without the flag and never connects (R4).
- Sign-in: every route refuses a request with no token, an expired one, or one with the wrong signature, issuer or audience, or no email (R82, R83). The test goes through the app's own list of routes, so a new route can't be missed.
- People: names from emails (R87); who added and last changed each kind of record, including the entries R31 writes; a name sent in the request is ignored (R88).
- Search: part of a name, any case, accented letters, `%` and `_`, the order, and the limit of 5 (R90–R93).
- Migrations: a new database, and a SQLite file from before migrations with its data kept.
- The built app: pages and refreshes get `index.html`, unknown API addresses and missing assets get 404, and other hosts are refused (§9).
- Settings: a missing one stops the app and is named; `DATABASE_URL` never reaches the built frontend.

**Frontend (Vitest + Testing Library)**: money, date and relative-date formatting; stage metadata; form validation; table search and sort behaviour; optimistic board update and rollback; the contrast of the text tokens in both modes (§5.1); the theme choice and its stored value, including a saved choice being kept, a missing or unrecognised value meaning System, and the device's setting changing while the app is open (R7, R8); the sign-in screen's messages (R81); the session ending, and signing out clearing what was loaded (R84, R85); the user menu; search by mouse and keyboard, and late answers to older text (R92–R95).

**End to end (Playwright Test with installed Chrome)**: starts the backend, the frontend and the stand-in for sign-in on test ports with a fresh seeded test database, then walks through what a salesperson does. One test signs in through the screen; the others start signed in.
1. Landing on the dashboard with sample data showing on every section.
2. Add, search, sort, edit and delete an organization, a contact and a deal; confirm the delete dialog text; refresh and check the changes are kept.
3. Filter contacts by status; open each record type and see its linked records.
4. Drag a deal to another column and within a column; check stage, probability, totals and the Deals table; refresh and check the order.
5. Log an activity with a follow-up; see it in the timeline and on the dashboard; mark it done.
6. Win a deal and see the dashboard figures and the contact's status change.
7. Choose Dark in the user menu, see the page, a dialog and a toast in dark colors, reload and find it still dark from the first paint, then choose Light; with System, follow the device both ways (R7, R8).
8. Signed out, open each page and see only the sign-in screen; sign in and land on the page asked for; sign out again (R80–R85).
9. Add a record of each kind and see who added it (R89).
10. Search for an organization, a contact and a deal by part of the name in the wrong case, and open each (R90–R94).
11. Fail the test on any console error.

A light-mode screenshot test compares the dashboard, the pipeline, a record table and a dialog in light mode with approved baseline screenshots, so light mode can't change by accident (R9). When a change alters how light mode looks on purpose, new baselines are taken and checked by eye before they're approved. The browser's clock is fixed to the same day as the servers', and the API answers wait until the bundled fonts have loaded, so charts and native controls are measured with the right fonts and the screenshots are the same on every run. Each platform keeps its own baselines. Layout tests check 1280 px, 1024 px and below 860 px; another test checks that nothing is loaded from the internet, with the stand-in in Supabase's place, and that the bundled fonts are used; a seed test checks that `npm run seed` brings back exactly the sample data.

Tests are necessary but not enough: before a change is called done, someone uses every section and action it touches in a real browser, the way a salesperson would, and checks each screen by eye with the console open and empty.
