# App shell and theme

Part of the Accountable spec; the index is in `docs/spec.md`. What holds for the whole app: starting it, saving, the theme, the navigation rail, the top bar, page layout and routes.

See also: `architecture.md` (§1) for where the theme is stored; `design.md` for the color tokens of each mode; `sign-in.md` for the user menu; `search.md` for the search box.

## 2. Requirements: general

- **R1** One command (`npm run dev`, after a one-time `npm install` and filling in the settings, §1) starts the app; opening the URL and signing in lands on the Dashboard.
- **R2** Every change is saved to the database immediately and is still there after a browser refresh and after the app restarts.
- **R3** The app needs an internet connection for Supabase, and loads nothing from anywhere else: its code and fonts come from the app itself. The tests run with no internet connection.
- **R4** `npm run seed` resets the data to the sample data. On a SQLite file it does so straight away. On Postgres it changes nothing and explains that it would delete the whole team's records, unless it's run as `npm run seed -- --replace-team-data`.
- **R5** Laid out for laptop and desktop screens (1280 px wide and up; usable down to 1024 px, where the record tables fit with every column showing), in a light mode and a dark mode.
- **R6** No errors or warnings in the browser console during normal use.
- **R7** The theme is chosen in the user menu (`sign-in.md`), on every page: Light, Dark or System. System uses light or dark mode to match the device's setting, and follows it when it changes while the app is open. A change applies at once, without a reload, and the whole app follows: every section, panel, table, form, dialog, menu, tooltip, chart and toast message.
- **R8** System is the default. The choice is remembered in the browser and is still in force after a refresh, after signing out and after the app restarts; a reload in dark mode shows dark from the first paint. A choice of light or dark saved before System existed is kept. If the stored value is missing or not recognised, the app uses System.
- **R9** Light mode changes only where a change to this spec says so. Screenshots of it are compared with approved ones on every check (§7).

## 5. Design

### 5.3 Layout and navigation

- Navigation rail: a full-height Midnight column, 88 px wide, fixed to the left edge and staying in place as the page scrolls. At the top, the Accountable mark (a Sea Green rounded square with "A"). Below it, one item each for Dashboard, Pipeline, Deals, Contacts and Organizations: a 22 px Lucide icon over a 10 px label ("Home", "Pipeline", "Deals", "Contacts", "Orgs"), in Sea Mist. The current section has a Sea Green tint fill and Sea Green icon and label. The rail stays Midnight in both modes. Below 860 px wide the rail becomes a row across the top.
- Top bar: a 40 px row at the top of the main area on every page, with the search box (`search.md`) on the left and the user menu's button (`sign-in.md`) at the right end. It sits straight on the page background, with no fill and no line under it, and scrolls with the page. The page's header row follows 24 px below. Below 860 px wide it sits under the rail's row, and the search box shrinks to fit.
- Main area on the page background (`--bg`), up to 1360 px wide. Under the top bar, each page starts with a header row: page title on the left; the table's own search and the primary action ("Add contact") on the right. Page titles are plain: no serif, no italic.
- Detail pages have a breadcrumb back to their list ("Contacts / Priya Shah").
- Routes: `/` Dashboard, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. Table search, sort, filter and page live in the URL query string, so a refresh keeps them. The sign-in screen has no route of its own (R80).
