# Search

Part of the Accountable spec; the index is in `docs/spec.md`. The search box in the top bar, which finds any organization, contact or deal.

See also: `records.md` (R10) for the search box on each table, which filters that table; `shell.md` (§5.3) for the top bar.

## 2. Requirements

- **R90** The search box is in the top bar on every page. It finds organizations, contacts and deals whose name contains the text typed, anywhere in the name.
- **R91** Search ignores case in every alphabet ("élan" finds "Élan"), and spaces at either end of the text. Every other character stands for itself, `%` and `_` included. Results are the same, in the same order, on SQLite and Postgres.
- **R92** Results appear as you type, from the second character, under the headings Organizations, Contacts and Deals. Each group shows its first 5 matches: names that start with the text first, then the rest, each set in alphabetical order. A group with no matches isn't shown.
- **R93** A group with more than 5 matches ends with "See all in Contacts" (or Organizations, or Deals), which opens that table with the same text in its own search box.
- **R94** Choosing a result opens the record's page, closes the results and clears the box.
- **R95** With no matches, the results say "Nothing found for “acme”." If the search fails, they say "Couldn't search. Check your connection and try again."

## 4. API

- `GET /api/search?q=` → `{organizations, contacts, deals}`, each `{items, more}`: up to 5 items, and whether there are others. Text of fewer than 2 characters, after trimming, gives empty groups.
  - Organization: `{id, name, industry}`
  - Contact: `{id, name, organization_name}`
  - Deal: `{id, name, organization_name, stage}`

The backend reads the names through SQLAlchemy Core and compares them in Python with `str.casefold()`. SQLite and Postgres ignore case in different ways, and SQLite only does it for unaccented letters. With a few hundred records this is quick, and it keeps the two databases in step.

## 5.5 Screens

- **The box**: 420 px wide at the left of the top bar, panel-colored, 8 px radius, with a Search icon and the placeholder "Search organizations, contacts and deals". Its accessible name is "Search Accountable", which sets it apart from a table's own search box.
- **The results**: a panel under the box and the same width, with the menu shadow (`--shadow-pop`). Group headings are 12/500 muted. Each result shows the name (14/500) and, muted, the organization or industry; a deal also has its stage badge.
- **Keyboard**: the down and up arrows move through the results, Enter opens the highlighted one, and Escape closes the results and keeps the text. The first result is highlighted, so typing a name and pressing Enter opens the best match. The box and its results follow the ARIA combobox pattern, and the number of results is announced.
- Requests wait until typing pauses for 200 ms. An answer to older text never replaces the answer to newer text.
