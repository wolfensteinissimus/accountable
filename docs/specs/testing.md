# Testing

Part of the Accountable spec; the index is in `docs/spec.md`. What the tests cover and how they run.

See also: `architecture.md` (§1) for the commands.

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
