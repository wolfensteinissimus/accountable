# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section. The toggle is an icon button with a label at the foot of the navigation rail, like the other rail items, so it shows on every page, including in the top row below 860 px wide. Dark mode uses the brand skill's dark colors: page background `#04232E`, black panels and cards.

## Constraints

- Light mode stays the default, and the app remembers the choice in the browser (localStorage), not in the database. The saved mode is applied before the page first paints, so a reload in dark mode never flashes light.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. A Playwright screenshot test compares light mode with baselines taken before the change (masking the toggle and anything that changes with the date), proving light mode looks as it did.
4. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
