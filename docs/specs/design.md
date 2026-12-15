# Design

Part of the Accountable spec; the index is in `docs/spec.md`. The look every screen shares: fonts, colors, tone, formatting, shared components and accessibility.

See also: `shell.md` for layout and navigation (§5.3); each area's own file for its screens (§5.5), including the sign-in screen and user menu (`sign-in.md`) and the search box (`search.md`).

## 5. Design

### 5.1 Brand foundations

The approved look is the clickable mockup "Accountable mockup B" (https://claude.ai/artifact/DqsBytuUjo1Pk13VYdQjDy, visible to its owner). Where this section and the mockup differ, this section wins.

From the brand skill, which takes priority over general design guidance.

**Fonts** (bundled through Fontsource)
- Instrument Sans for headings, body and UI.
- No Instrument Serif and no italics in the app: headings and empty states stay in plain Instrument Sans, so the interface reads strict and businesslike. The serif is kept for marketing material.
- JetBrains Mono for numbers that are read as figures: money, percentages, counts in KPI tiles, dates in tables and timelines, record ids. Use tabular figures so columns line up.

**Type scale**: page title 28/600, section title 18/600, body 14/400, small and labels 12/500, KPI figure 32/500 in JetBrains Mono.

**Modes.** There are two modes, light and dark; the theme (R7) decides which is in force. Each mode is one set of values for the same color tokens, all in `frontend/src/theme/tokens.css`: light under `:root`, dark under `:root[data-theme='dark']`. Components use only the tokens, never a raw color and never a dark-only override of their own, so everything follows the mode by itself (R7). Each mode also sets `color-scheme` (`light` or `dark`), so native scrollbars, date pickers and form controls match.

**Color tokens** (CSS variables in `frontend/src/theme/tokens.css`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F0F4F5` | `#04232E` | page background |
| `--panel` | `#FFFFFF` | `#000000` black | panels, cards, dialogs, menus, tooltips, toasts |
| `--rail` | `#073B4C` Midnight | `#073B4C` Midnight | the navigation rail |
| `--rail-ink` | `#CDD8DB` Sea Mist | `#CDD8DB` Sea Mist | text and icons on the rail |
| `--ink` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | text, icons |
| `--ink-muted` | Midnight at 65% | Sea Mist at 65% | secondary text |
| `--ink-faint` | Midnight at 10% | Sea Mist at 12% | table row dividers, input outlines, hover fills, chart grid lines |
| `--primary` | `#06D6A0` Sea Green, Midnight text | same | primary buttons, Won, positive figures |
| `--secondary` | `#FFC145` Marigold, Midnight text | same | Qualified, highlights |
| `--tertiary` | `#F78C6B` Coral, Midnight text | same | Proposal |
| `--info` | `#118AB2` Cerulean, white text | same | Lead status, Negotiation, focus ring |
| `--alert` | `#EF476F` Raspberry, white text | same | late deals, overdue follow-ups, delete actions, errors |
| `--primary-text` | Sea Green darkened (around `#047A5B`) | Sea Green lightened (around `#5CE8C1`) | Sea Green used as small text |
| `--secondary-text` | Marigold darkened (around `#8A5A00`) | Marigold lightened (around `#FFD27A`) | Marigold used as small text |
| `--info-text` | Cerulean darkened (around `#0B6F90`) | Cerulean lightened (around `#5CC3E6`) | links, Cerulean used as small text |
| `--alert-text` | Raspberry darkened (around `#C2264D`) | Raspberry lightened (around `#FF7A98`) | Raspberry used as small text: late dates, overdue labels, field errors |
| `--on-fill` | Midnight | Midnight | text on Sea Green, Marigold, Coral and Sea Mist fills: primary buttons, the Accountable mark, badges |
| `--on-fill-strong` | white | white | text on Cerulean, Raspberry and Midnight fills |
| `--btn-dark` | Midnight | Midnight | the dark button ("Find a contact") |
| `--lost` | Midnight at 35% (`#A8BAC0`), Midnight text | `#3D5660`, Sea Mist text (`--lost-text`) | the Lost stage |
| `--alert-tint`, `--secondary-tint` | light Raspberry and light Marigold tints | dark Raspberry and dark Marigold tints (the color at about 16% on black) | overdue and due-today follow-up cards |
| `--shadow` | `0 1px 2px` Midnight at 6% | none | lifting panels off the page |
| `--shadow-pop`, `--shadow-tip`, `--shadow-dialog`, `--shadow-lift` | soft Midnight shadows | a faint Sea Mist ring (Sea Mist at 16–24%) with a black shadow | menus, comboboxes, chart tooltips, dialogs, and a card being dragged: in dark mode a black pop-up over a black panel needs the ring to show its edge |
| `--toast-bg`, `--toast-text`, `--toast-border` | Sonner's own light colors (white, near-black, light grey), so toasts look as they did | `--panel`, `--ink`, `--ink-faint` | toast messages |

Other colors the app needs (input outlines, hover fills, the board's column tints, translucent closed-stage cards, the active rail tint, chart grid, cursor and baseline) are tokens too, each with a light value equal to the color it replaced. A unit test fails on any hex, `rgb()` or `hsl()` color in the frontend outside `tokens.css`. `--ink` is only ever text on the page's own surfaces: text on a brand fill uses `--on-fill` or `--on-fill-strong`, which stay the same in both modes. The stage colors below are tokens (`--stage-new` … `--stage-lost`), not hex values in the code.

The brand fills (Sea Green, Marigold, Coral, Cerulean, Raspberry) are the same in both modes and keep their own text color, so badges, buttons, stage dots and chart series look the same on either background.

**Contrast.** `--ink` and the text tokens (`--primary-text`, `--secondary-text`, `--info-text`, `--alert-text`) reach at least a 4.5:1 contrast ratio on the panels of their mode: the darkened values on white in light mode, the lightened values on black in dark mode. In dark mode they, and `--ink-muted`, also reach 4.5:1 on the `#04232E` page background. A unit test checks both modes from `tokens.css`. Sea Green and Marigold are never used for small text at full brightness in either mode.

**Stage colors**, used on badges, board column headers, chart series and the funnel:

| Stage | Color |
|---|---|
| New | Sea Mist `#CDD8DB`, Midnight text |
| Qualified | Marigold |
| Proposal | Coral |
| Negotiation | Cerulean |
| Won | Sea Green |
| Lost | `--lost`: Midnight at 35% with Midnight text in light mode, `#3D5660` with Sea Mist text in dark mode, so lost deals recede in both |

Stage colors are the same in both modes apart from Lost. Raspberry is kept for what needs attention (late, overdue, delete), so it isn't a stage color.

**Contact status colors**: Lead = Cerulean, Qualified = Marigold, Customer = Sea Green.

**Surfaces**: panels are white in light mode and black in dark mode, rounded (16 px radius for page panels and pipeline-strip cards; 8 px for cards on the board and for inputs), with no outline. In light mode a very soft shadow (`0 1px 2px` Midnight at 6%) lifts them off the page; in dark mode there is no shadow, and the black panels stand apart from the `#04232E` page by their color alone. No borders on one edge of a panel, no single-line rule across the top of the page, and no gradient fills except, if at all, a subtle one on the funnel bands.

**Spacing**: 4 px base. Page padding 32 px top and 40 px sides; gaps between panels 24 px; panel padding 24–32 px.

### 5.2 Tone and formatting

- Plain business English, short labels, no jargon, no exclamation marks. Buttons say what they do: "Add deal", "Log activity", "Delete contact".
- Money always shows its currency: `$48,500 USD` in tables, cards and detail pages; on chart axes and in tight spots a compact form like `$1.2M` with "USD" in the chart's title or axis label. Cents are shown only when not zero.
- Probability: `75%`. Dates: `12 Mar 2026` in tables and timelines; relative wording for follow-ups ("Due tomorrow", "3 days overdue"). Times in timelines: `14:30`.
- Empty states say what's missing and offer the action: "No activities yet. Log the first one."
- Error toasts say what failed and what to do: "Couldn't save the deal. Check your connection to the app and try again."

### 5.4 Shared components

Every component takes its colors from the tokens (§5.1), so each one below looks right in both modes without code of its own for dark mode.

- **DataTable** (TanStack Table): panel; header row in 12/500 Midnight-muted with sort arrows; rows 48 px, divided by faint lines; hover fill `--ink-faint`; row actions (Edit, Delete) appear as icon buttons at the right, always visible for keyboard users. Pagination at the foot with the total count.
- **Badge**: pill with the stage or status color and its text color.
- **Late marker**: a Raspberry "Late" badge next to the close date, and the date itself in Raspberry. On a board card, a Raspberry pill "Late · 12 days".
- **Money**: renders JetBrains Mono with currency (§5.2).
- **FormDialog** (Radix Dialog + React Hook Form + Zod): 520 px wide, title "Add deal" / "Edit deal", labelled fields, required fields marked, Cancel and a primary Save button. Escape and Cancel close without saving. Selects for organization and contact are searchable comboboxes.
- **ConfirmDialog**: title "Delete {name}?", the effect from R43 as body text, Cancel and a Raspberry "Delete" button. Focus starts on Cancel.
- **Timeline**: a vertical list; each entry has a round icon in its type color (note, call, email, or a stage/status icon for system entries), the description, linked records as links, the date and time, and who added it ("by Priya Shah", or "Sample data" for sample entries, R89). Follow-ups show "Follow up 14 Mar" with a done checkbox; overdue ones in Raspberry. User entries have Edit and Delete in a menu. System entries are styled quieter (muted text, smaller icon).
- **Toasts** (Sonner) confirm saves and deletes ("Deal saved") and report errors. Their colors come from the toast tokens (§5.1) through Sonner's `--normal-bg`, `--normal-text` and `--normal-border` variables, so they follow the mode and look as before in light mode.
- **Charts** (Recharts): axis labels, ticks and tooltips use `--ink-muted` and `--panel`, grid lines `--ink-faint`, series the brand fills; colors are read from the tokens, so a chart redraws when the mode changes.

### 5.6 Accessibility and polish

- All actions reachable by keyboard; visible focus ring (2 px Cerulean outline, offset).
- Color is never the only signal: late deals and overdue follow-ups also have text ("Late", "Overdue").
- Charts have accessible titles and a tooltip on hover; figures are also in text nearby (KPI tiles, stage table).
- Loading states use skeleton blocks the size of the content, not spinners, so the layout doesn't jump.
- Transitions are short (150 ms) and respect `prefers-reduced-motion`. Switching mode is instant, with no color transition.
- The user menu and the search box work fully by keyboard, with the focus ring in both modes.
