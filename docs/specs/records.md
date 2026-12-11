# Records: tables, forms and deletes

Part of the Accountable spec; the index is in `docs/spec.md`. What organizations, contacts and deals have in common.

See also: `organizations.md`, `contacts.md` and `deals.md` for each one's fields and delete rules; `design.md` (§5.4) for the table, form and confirmation components.

## 2. Requirements

### Tables (Organizations, Contacts, Deals)

- **R10** Each table has a search box that filters rows as you type, matching any visible text column (case-insensitive).
- **R11** Clicking a column heading sorts by it; clicking again reverses; a third click clears. The heading shows the direction.
- **R12** Each table has an "Add" button that opens a form in a dialog.
- **R13** Each row has Edit (opens the same form, filled in) and Delete actions. Clicking the row elsewhere opens the record's page.
- **R14** Delete opens a confirmation dialog that names the record and says what happens to linked records, with counts (see R40–R42). Nothing is deleted until confirmed.
- **R15** Tables are paginated at 25 rows, with the total count shown ("150 contacts").

### Records and fields

- **R24** Email and website are checked for a plausible format when filled in. Forms show field errors inline and don't submit until fixed. The backend validates the same rules and returns 422 with field errors.

### Deletes

- **R43** The confirmation dialog states the effect with counts, for example: "Delete Northwind Traders? Its 4 contacts and 3 deals will be kept, with no organization."
