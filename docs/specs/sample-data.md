# Sample data

Part of the Accountable spec; the index is in `docs/spec.md`. What `npm run seed` and a new database contain.

See also: `architecture.md` (§1) for when the database is seeded; `shell.md` (R4) for resetting it.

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

None of it was added by a person, so it shows "Sample data" where a name would be (R88). Nothing in it signs in or needs an account.

`npm run seed` drops and recreates the tables, then loads the data; on Postgres only with its flag (R4). People are recorded again the next time they use the app. It prints what it did ("Loaded 50 organizations, 150 contacts, 100 deals, 400 activities.").
