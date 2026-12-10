# Plan: dark mode

How the change in `intent.md` gets built, so the product matches `docs/spec.md` (R5, R7–R9, §1, §5.1, §5.3, §5.4, §5.6, §7).

The approach: first record light mode as it is today in screenshots, then move every color into tokens without changing light mode, then add the dark values, and only then the toggle. Each phase ends with `npm run check` passing and is committed on its own, so the review can see that the light-mode baselines were taken before any CSS changed.

No new dependencies. The mode is a few lines of state on `localStorage` with React's `useSyncExternalStore`. The Moon and Sun icons come from Lucide React, which the app already uses. Sonner takes its colors from CSS variables (`--normal-bg`, `--normal-text`, `--normal-border`) that its `style` prop can set, and Recharts takes colors as props.

## Files that change

### Frontend

| File | Change |
|---|---|
| `frontend/index.html` | A small inline script in `<head>`, before any stylesheet or module, reads `accountable-theme` from `localStorage` and sets `data-theme="dark"` on `<html>` when the value is `dark`. Anything else, or a `localStorage` that throws, means light (R8). |
| `frontend/src/theme/tokens.css` | Every color the app uses becomes a token here. Light values stay exactly as today under `:root`. A new `:root[data-theme='dark']` block holds the dark values from spec §5.1 and `color-scheme: dark`. New tokens replace the raw colors listed below, each with a light value equal to the color it replaces. |
| `frontend/src/theme/global.css` | Its 34 raw colors (`#fff`, `rgba(7, 59, 76, …)`, `rgba(255, 255, 255, 0.6)` and similar) become tokens. Text on brand fills (`.btn`, `.rail-mark`) moves from `--ink` to `--on-fill`, and `.btn.dark`'s background from `--ink` to `--btn-dark` (see Risks). New rules for the toggle at the foot of the rail, and at the right end of the top row below 860 px. No `[data-theme]` selector here: only `tokens.css` knows about modes. |
| `frontend/src/theme/mode.ts` (new) | The mode's state, in one place: the storage key and accepted values, `readMode()`, `setMode(mode)` (writes `localStorage`, sets or removes `data-theme` on `<html>`, notifies subscribers) and a `useMode()` hook on `useSyncExternalStore`. |
| `frontend/src/components/ModeToggle.tsx` (new) | The rail button: a Moon icon and "Dark" in light mode, a Sun icon and "Light" in dark mode. Its accessible name is "Switch to dark mode" or "Switch to light mode" (§5.3). |
| `frontend/src/components/Rail.tsx` | Renders `ModeToggle` at the foot of the rail. |
| `frontend/src/lib/stages.ts` | Its 15 hex values (stage, status and activity colors) become `var(--stage-…)`, `var(--on-fill)` and `var(--on-fill-strong)` references, so badges, column headers, timeline icons and the funnel follow the mode. |
| `frontend/src/pages/dashboard/Figures.tsx`, `WonLost.tsx` | Their 14 raw colors (series, grid, ticks, cursor, baseline, dot outlines) become token references. |
| `frontend/src/pages/dashboard/FollowUps.tsx` | The inline `background: var(--bg)` badge style moves to a class. |
| `frontend/src/pages/DealPage.tsx` | The stage selector's inline `#fff` background and `rgba(7,59,76,.2)` outline move to a class that uses tokens. |
| `frontend/src/App.tsx` | The `Toaster` gets `--normal-bg`, `--normal-text` and `--normal-border` from `--toast-bg`, `--toast-text` and `--toast-border` through its `style` prop. |

New tokens, all in `tokens.css`:

- **Text on fills:** `--on-fill` (Midnight in both modes: text on Sea Green, Marigold, Coral, Sea Mist and the light Lost) and `--on-fill-strong` (white in both modes: text on Cerulean, Raspberry and Midnight). Both are needed because `--ink` turns Sea Mist in dark mode.
- **Stages:** `--stage-new` … `--stage-lost`, and `--lost-text`.
- **Surfaces and lines:** `--line` (input and button outlines, today Midnight at 20%), `--panel-translucent` (closed strip cards, today white at 60%), `--shadow-lift` (hover and drag shadows), `--primary-tint` (active rail item, Won column), `--btn-dark`, `--alert-tint` and `--secondary-tint`.
- **Charts:** `--chart-grid`, `--chart-cursor`, `--chart-baseline` and `--chart-dot-ring` (today `#fff`, the panel color).
- **Toasts:** `--toast-bg`, `--toast-text` and `--toast-border`.

The unused `--sea-mist` token goes, replaced by `--stage-new`.

### Backend

| File | Change |
|---|---|
| `backend/accountable/config.py` | `now()` honours an `ACCOUNTABLE_TODAY` environment variable (`YYYY-MM-DD`, at noon) when nothing is frozen in process, and refuses a malformed value. Without it nothing changes. `seed.py` already takes its dates from `config.today()`, so the seeded sample data follows the same fixed day. |

### Tests

| File | Change |
|---|---|
| `frontend/src/theme/contrast.test.ts` | Reads both blocks of `tokens.css` and checks both modes (see Proof). |
| `frontend/src/theme/tokens.test.ts` (new) | No raw color outside `tokens.css`, and the light and dark blocks hold the same tokens. |
| `frontend/src/theme/mode.test.ts` (new) | The mode's state and storage. |
| `frontend/src/components/ModeToggle.test.tsx` (new), `Rail.test.tsx` | The toggle and its place in the rail. |
| `frontend/src/lib/stages.test.ts` (new, or the existing tests that check stage colors) | Token references instead of hex values. |
| `backend/accountable/tests/test_config.py` (new) | `ACCOUNTABLE_TODAY`. |
| `playwright.config.ts` | Sets `ACCOUNTABLE_TODAY` in the test servers' `env`. Splits the tests into two projects: `light-screenshots`, which runs only `light-screenshots.spec.ts`, and the default project, which ignores that spec and depends on it, so the screenshots are taken first on the freshly seeded database. |
| `e2e/light-screenshots.spec.ts` (new), with committed baselines in `e2e/light-screenshots.spec.ts-snapshots/` | Proves light mode is unchanged (R9). |
| `e2e/dark-mode.spec.ts` (new) | Proves the toggle works and is remembered (R7, R8). |

### Docs

| File | Change |
|---|---|
| `docs/spec.md` | Already describes the product with dark mode. It gains `--on-fill`, `--on-fill-strong` and `--btn-dark` in the §5.1 token table, and is updated again if building the change turns up anything else. |
| `docs/changes/dark-mode/*.png` | `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png`. |
| `docs/STATUS.md` | Each phase as it's done. |

## Order of work

### Phase 0: record light mode as it is today

Nothing visible changes. This phase comes first because the baselines must show the app before any styling change.

1. `ACCOUNTABLE_TODAY` in `config.py`, with its pytest.
2. `playwright.config.ts`: the fixed date for the test servers and the two projects.
3. `e2e/light-screenshots.spec.ts`: at 1440 × 900, with the browser clock fixed to the same date (`page.clock`, because the frontend computes "Dec 2026", "Due tomorrow" and late pills from the browser's date), full-page screenshots of the dashboard, the pipeline, the Contacts table, a deal page and the "Add deal" dialog. Animations are off. The foot of the rail, where the toggle will go, is masked; it holds nothing yet.
4. Generate the Mac baselines locally. Push, and take the Linux baselines from the CI run's uploaded report, where Playwright writes missing baselines as the actual images. Commit both sets.
5. `npm run check` passes. Commit Phase 0 on its own.

### Phase 1: every color in one place, light mode unchanged

1. Add the new tokens to `tokens.css` with light values equal to the colors they replace.
2. Replace every raw color in `global.css`, `stages.ts`, `Figures.tsx`, `WonLost.tsx`, `FollowUps.tsx`, `DealPage.tsx` and the `Toaster`. Move text on brand fills to `--on-fill` and `--on-fill-strong`.
3. Add `tokens.test.ts`, which fails on any raw color left outside `tokens.css`.
4. The light-mode screenshots still match their Phase 0 baselines, which proves this was a pure refactor. In the browser, check by eye that the charts still draw their colors (see Risks).

### Phase 2: the dark values

1. Add `:root[data-theme='dark']` to `tokens.css` with the spec §5.1 values: page `#04232E`, black panels, Sea Mist ink, lightened text colors, `#3D5660` for Lost, dark tints, no shadow, `color-scheme: dark`.
2. Extend `contrast.test.ts` to both modes, and `tokens.test.ts` to check that both blocks hold the same tokens.
3. Set `data-theme="dark"` by hand in the browser and check by eye: every section, a dialog, a menu, a combobox, a tooltip, a toast, both charts, the funnel, the board while dragging, a date picker, the focus rings, and the "Find a contact" button on the dark page.

### Phase 3: the toggle and remembering it

1. `mode.ts` and `mode.test.ts`.
2. The inline script in `index.html`, with a comment pointing to `mode.ts` (and one back).
3. `ModeToggle.tsx` in the rail, styled at full width and below 860 px. Add `ModeToggle.test.tsx` and update `Rail.test.tsx`.
4. Confirm the charts redraw in the new mode when the toggle is used.

### Phase 4: end-to-end proof and screenshots

1. `e2e/dark-mode.spec.ts`.
2. The light-mode screenshots, now with the toggle in its masked place, still match the Phase 0 baselines.
3. Take the four screenshots (the dashboard and the pipeline, light and dark) at 1440 × 900 on the seeded data and save them in `docs/changes/dark-mode/`. They are a record for the review, not part of the test suite.
4. Use every section in both modes in a real browser with the console open and empty (spec §7).
5. `npm run check` passes. Update `docs/STATUS.md`.

## Risks

- **`--ink` does two jobs today.** It is the page's text color, but `.btn` and `.rail-mark` also use it as the Midnight text on Sea Green, and `.btn.dark` uses it as its background. If `--ink` simply turned Sea Mist, primary buttons would get Sea Mist text on Sea Green, which fails contrast, and "Find a contact" would become a pale button with white text. Phase 1 splits these out into `--on-fill` and `--btn-dark` before any dark value exists. `--btn-dark` stays Midnight in dark mode, like the rail. If a Midnight button on the `#04232E` page looks too faint, that's a question for the brand owner, not a quiet fix.
- **Screenshot baselines differ between Mac and Linux.** Playwright names baselines by project and platform (`…-light-screenshots-darwin.png`, `…-linux.png`), so each platform keeps its own set. The Linux set has to come from CI (Phase 0, step 4). If that's awkward, the fallback is a Linux container with the same Chrome channel.
- **The screenshots depend on the date and on other tests.** Sample data dates are relative to the seed day, the frontend reads the browser's date, and the other specs change the shared database. The fixed `ACCOUNTABLE_TODAY`, the fixed browser clock, and running the screenshot project first on a fresh seed deal with all three. Small leftovers, such as a blinking caret in the dialog, are masked rather than hidden behind a loose pixel threshold.
- **Baselines taken after a styling change would prove nothing.** Phase 0 is committed on its own, before any CSS changes, and the review checks that the baseline images come from that commit.
- **Recharts and CSS variables.** Recharts writes colors into SVG attributes and inline styles. `var(--token)` works in a `style` and in `fill` and `stroke` presentation attributes in Chrome, but every place (ticks, the tooltip cursor, dot rings) has to be confirmed in Phase 1. If one fails, that chart reads the resolved values with `getComputedStyle` and reads them again when `useMode()` changes. The values still come only from `tokens.css`.
- **Sonner's own light colors.** Its light toast is white with `var(--gray12)` text and a `var(--gray4)` border, not the app's panel and ink. To keep light toasts unchanged (R9), the light toast tokens take Sonner's resolved values. Inline `style` on the toaster overrides Sonner's theme block, so dark toasts get `--panel`, `--ink` and `--ink-faint`.
- **The inline script and `mode.ts` must agree.** The script can't import `mode.ts`, so the key and values exist twice. The end-to-end reload test catches any drift, and each place has a comment pointing to the other.
- **A flash of light on reload.** The inline script runs before the stylesheet and React, so it prevents this. The end-to-end test checks `<html>` at `domcontentloaded`, without waiting for React.
- **Dark panels barely stand out.** Black panels on `#04232E` are only about 1.3:1, and dark mode has no shadow. This follows the brand. If the Phase 2 check finds the board's drag state or the panels unclear, that goes back to the brand owner.
- **Native controls.** Date pickers, scrollbars and `<select>` follow `color-scheme`. The Phase 2 check covers them.
- **The `tokens.test.ts` scan could catch non-colors.** A plain `#…` pattern could match an id or URL fragment. The test matches only 3-, 4-, 6- or 8-digit hex values in color positions, plus `rgb()`, `rgba()` and `hsl()`. No file has a false positive today.
- **The secrets check fails today.** The local `make-it-fail` branch holds a fake key (commit 134ee1a), so `npm run check` can't pass until that branch is deleted. It's unrelated to this change but blocks every phase's "check passes". Deleting it is the user's call.

## Proof

### Unit tests

**Frontend (Vitest)**

- **Contrast in both modes** (`contrast.test.ts`, §5.1)
  - Light mode: `--ink`, `--primary-text`, `--secondary-text`, `--info-text` and `--alert-text` reach 4.5:1 on `--panel`, as today.
  - Dark mode: those tokens and `--ink-muted` reach 4.5:1 on both `--panel` and `--bg`.
  - Both modes: `--on-fill` reaches 4.5:1 on Sea Green, Marigold, Coral and `--stage-new`, and `--lost-text` on `--stage-lost`.
- **Tokens in one place** (`tokens.test.ts`, §5.1)
  - No hex, `rgb()`, `rgba()` or `hsl()` color appears in any `.ts`, `.tsx` or `.css` file under `frontend/src` except `tokens.css` (tests excluded).
  - The dark block and the light block hold the same set of tokens.
  - `global.css` contains no `[data-theme` selector.
- **Mode state** (`mode.test.ts`, R8)
  - With no stored value, the mode is light. `light` and `dark` are read back as stored. An unrecognised value means light.
  - `setMode('dark')` writes `localStorage`, sets `data-theme="dark"` on `<html>` and re-renders a component that uses `useMode()`. `setMode('light')` removes the attribute.
  - If `localStorage` throws, the mode still switches for the session.
- **Toggle** (`ModeToggle.test.tsx`, `Rail.test.tsx`, §5.3, §5.6)
  - In light mode the button is named "Switch to dark mode" and shows "Dark".
  - Clicking it switches to dark; the button is then named "Switch to light mode" and shows "Light".
  - It works from the keyboard with Enter and Space.
  - The rail renders it after the five section links.
- **Stage colors** (`stages.ts` tests): each stage, status and activity type maps to its token references.

**Backend (pytest)**

- **Fixed date** (`test_config.py`)
  - With `ACCOUNTABLE_TODAY=2026-03-15`, `today()` is 15 March 2026.
  - Without it, `today()` is the real date.
  - `config.freeze()` still wins over the variable.
  - A value that isn't a date is refused with a clear error.

### End-to-end tests (Playwright)

**Light mode unchanged** (`light-screenshots.spec.ts`, R9, success criterion 3): the dashboard, the pipeline, the Contacts table, a deal page and the "Add deal" dialog in light mode match the Phase 0 baselines, with the toggle and anything that changes with the date masked.

**Toggle and remembering** (`dark-mode.spec.ts`, R7, R8, success criterion 2):

1. A first visit is in light mode: `<html>` has no `data-theme`, and the page background is `#F0F4F5`.
2. Clicking "Switch to dark mode" turns the page background to `#04232E` and a panel to black at once, without a reload. The button is now "Switch to light mode".
3. In dark mode, the opened "Add deal" dialog, the toast after saving, and the dashboard chart's grid lines use dark token values.
4. After a reload, `<html>` already has `data-theme="dark"` at `domcontentloaded`, before the app renders, and the page stays dark on another section.
5. Switching back to light and reloading shows light.
6. A stored value that isn't `light` or `dark` (set with `addInitScript`) shows light.
7. The toggle is reachable by keyboard and works with Enter. Below 860 px wide it sits at the right end of the top row.

**Everything else as before**: the existing specs (journey, layout, offline, the console-error check, records, board, dashboard) pass unchanged, showing that the toggle didn't break the layout or add console errors.

### By eye

Every section, dialog, menu, toast and chart in both modes, in a real browser with the console open and empty, as spec §7 asks. The four screenshots in this folder record the dashboard and the pipeline (success criterion 4).

## Changes while building

What building found, and how the change differs from the plan above:

- **The toggle is hidden, not masked, in the light screenshots.** A Playwright mask paints a box over an element, so masking the new toggle would have made the screenshots differ from baselines taken without it. `e2e/light-screenshots.css`, applied only while the screenshots are taken, hides it instead, so the rail looks exactly as it did.
- **Every test page's clock is fixed** (`e2e/fixtures.ts`), not only the screenshot spec's. With the backend on a fixed day and the browser on the real one, the two disagreed; `pipeline.spec.ts` and `activities.spec.ts` now take "today" from `e2e/today.ts` too.
- **The fonts load before the data does** in the screenshot spec. Recharts measures axis labels once, and a native `<select>` draws its text once, so a font still loading left a few pixels off at random. The first baselines had caught that state, so they were retaken, still on the pre-dark-mode code (a worktree at the plan's commit with only the Phase 0 test files), with the font guard in place. Eight runs in a row then matched.
- **No `readMode()`.** `index.html`'s inline script is the only thing that reads the stored mode, so `mode.test.ts` runs that script itself (taken from `index.html`) for the storage cases, and checks it uses the same key as `mode.ts`.
- **The dark block only overrides what changes.** `contrast.test.ts` checks that it introduces no token light mode lacks, rather than repeating the brand fills, which are the same in both modes.
- **Pop-ups get a faint Sea Mist ring in dark mode** (`--shadow-pop`, `--shadow-tip`, `--shadow-dialog`, `--shadow-lift`): a black menu or tooltip over a black panel otherwise had no visible edge. Recorded in spec §5.1.
- **The combobox's search field** had no background of its own and took the browser's native one: white, like the panel, in light mode, but grey under `color-scheme: dark`. It now uses `--panel`.

