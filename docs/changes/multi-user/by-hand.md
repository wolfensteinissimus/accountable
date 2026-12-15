# Multi-user: checks by hand

The automated tests never touch Supabase, so these steps are done by hand against a real Supabase project, with the real settings in `.env` (plan.md, Proof, "By hand"). `DATABASE_URL` is the session pooler string, on port 5432.

## Phase 1: Postgres and sign-in

1. Start the app once on a Supabase database with no `accountable` schema. In the SQL editor, check that:
   - the schema `accountable` exists, and `accountable.alembic_version` holds `0002`;
   - `people`, `organizations`, `contacts`, `deals` and `activities` are in `accountable`, and none of them is in `public`;
   - there are 50 organizations, 150 contacts and 100 deals.
2. Column types: `deals.value_cents` is `bigint`. `created_by` and `updated_by` are `text` on the four record tables, with foreign keys `fk_<table>_created_by` and `fk_<table>_updated_by` to `accountable.people(id)`. In the app, save a deal worth $1,000,000,000 and check it reads back the same.
3. Restart: nothing is reseeded and the version stays `0002`. Delete every record through the app, restart, and it stays empty.
4. Sign in, then add an organization, a contact, a deal and an activity:
   - new ids follow the sample ids (51, 151, 101) with no duplicate-key error;
   - a `people` row exists for you;
   - `created_by` and `updated_by` hold your id.
5. Edit each kind of record, move a deal on the board, and win a deal whose contact is a lead. The stage and status entries and the contact show your name.
6. Delete an organization with contacts and deals, a contact with activities and deals, and a deal with activities. Each succeeds, with Postgres enforcing the foreign keys.
7. Sign in as a second person. Each of you sees the other's name, and sample records show "Sample data".
8. In two tabs as two people, drag deals within and across columns at nearly the same time. The positions in each stage stay 0 to n-1:
   `select stage, array_agg(position order by position) from accountable.deals group by stage;`
9. `npm run seed`:
   - on its own, it prints the refusal, exits non-zero and changes nothing;
   - `npm run seed -- --replace-team-data` says "Loaded 50 organizations… into the team's Postgres database", without the connection string;
   - afterwards `people` is empty, and a new record gets the next id with no duplicate-key error.
10. Drop `accountable` and start two instances at once. One migrates and seeds; the other waits, then does nothing. The sample data is loaded once and there is one version row. During start, `select * from pg_locks where locktype = 'advisory';` shows key 7301001; afterwards it's gone.
11. Make startup fail on purpose, for example with a stray `accountable.people` table on a schema at `0001`. The app stops with the error, and the schema is left as it was.
12. Signing up with the publishable key is refused (sign-ups are turned off in Supabase).

## Phase 2: search on Postgres

13. Search for an accented name, a name with `%` in it, and names in the wrong case. The results are the same as on SQLite (`npm run dev:local`).

## Phase 3: the built app (R103)

14. `npm run build`, then `npm start` with the real settings. Sign in at http://127.0.0.1:8000.
15. Refresh `/deals/12`: the deal page comes back, not a 404.
16. Use every section in Light, Dark and System with the browser console open: it stays empty.
17. Check how "Added by <name>" and "Last changed by <name>" read for real people.
18. Sign out in one of two tabs: both show the sign-in screen. The other tab says "Your session has ended. Sign in again."; Supabase can't tell it apart from an expired session.

## Linux screenshots

19. CI no longer runs the end-to-end tests, so the five Linux light-mode baselines (`e2e/light-screenshots.spec.ts-snapshots/*-linux.png`) are out of date until someone retakes them by running the end-to-end tests on Linux. Check each by eye against the Mac ones; the dialog's must have the magenta box over the initials.

## Render (R100–R102)

20. Create the service from `render.yaml` with the settings in Render's dashboard, and sign in at its `onrender.com` address.
