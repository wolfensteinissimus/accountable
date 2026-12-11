# App shell and light/dark mode

Part of the Accountable spec; the index is in `docs/spec.md`. What holds for the whole app: starting it, saving, the two modes, the navigation rail, page layout and routes.

See also: `architecture.md` (§1) for where the mode is stored; `design.md` for the color tokens of each mode.

## 2. Requirements: general

- **R1** One command (`npm run dev`, after a one-time `npm install`) starts the app; opening the URL lands on the Dashboard.
- **R2** Every change is saved to the database immediately and is still there after a browser refresh and after the app restarts.
- **R3** The app works with no internet connection.
- **R4** `npm run seed` resets the data to the sample data.
- **R5** Laid out for laptop and desktop screens (1280 px wide and up; usable down to 1024 px, where the record tables fit with every column showing), in a light mode and a dark mode.
- **R6** No errors or warnings in the browser console during normal use.
- **R7** A toggle on every page (§5.3) switches between light and dark mode at once, without a reload, and the whole app follows: every section, panel, table, form, dialog, menu, tooltip, chart and toast message.
- **R8** Light mode is the default. The choice is remembered in the browser and is still in force after a refresh and after the app restarts; a reload in dark mode shows dark from the first paint. If the stored value is missing or not recognised, the app uses light mode. The device's own dark mode setting is ignored.
- **R9** Light mode looks exactly as it did before dark mode was added, apart from the toggle.

## 5. Design

### 5.3 Layout and navigation

- Navigation rail: a full-height Midnight column, 88 px wide, fixed to the left edge and staying in place as the page scrolls. At the top, the Accountable mark (a Sea Green rounded square with "A"). Below it, one item each for Dashboard, Pipeline, Deals, Contacts and Organizations: a 22 px Lucide icon over a 10 px label ("Home", "Pipeline", "Deals", "Contacts", "Orgs"), in Sea Mist. The current section has a Sea Green tint fill and Sea Green icon and label. At the foot of the rail, the **mode toggle** (R7): a button styled like the rail items, a 22 px Lucide icon over a 10 px label, in Sea Mist. In light mode it shows a Moon icon and "Dark"; in dark mode a Sun icon and "Light", so it always says what it switches to. Its accessible name is "Switch to dark mode" or "Switch to light mode". The rail stays Midnight in both modes. Below 860 px wide the rail becomes a row across the top, with the toggle at its right end.
- Main area on the page background (`--bg`), up to 1360 px wide. Each page starts with a header row: page title on the left; search and the primary action ("Add contact") on the right. Page titles are plain: no serif, no italic.
- Detail pages have a breadcrumb back to their list ("Contacts / Priya Shah").
- Routes: `/` Dashboard, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. Table search, sort, filter and page live in the URL query string, so a refresh keeps them.
