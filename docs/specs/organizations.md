# Organizations

Part of the Accountable spec; the index is in `docs/spec.md`. The companies the business deals with.

See also: `records.md` for the table, forms and deletes; `activities.md` (R52) for the merged timeline.

## 2. Requirements

- **R20 Organization**: name (required), website, industry, notes.
- **R40** Deleting an organization keeps its contacts and deals and clears their organization.

## 3. Data model

### organizations

| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| name | text, not null | |
| website | text | |
| industry | text | free text, with suggestions in the form |
| notes | text | |
| created_at, updated_at | text | |
| created_by, updated_by | text FK → people, nullable | who added it and who last changed it (R88); empty for sample data |

## 4. API

### Organizations
- `GET /api/organizations` — all, each with `contact_count`, `deal_count`, `open_value`
- `POST /api/organizations`, `GET/PUT/DELETE /api/organizations/{id}`
- `GET /api/organizations/{id}` includes its contacts and deals
- `GET /api/organizations/{id}/timeline`
- `GET /api/organizations/{id}/delete-impact` → `{contacts, deals}`

## 5.5 Screens

**Organizations list**: columns Name, Industry, Website (link, opens in a new tab), Contacts, Deals, Open value.
**Organization page**: details panel (name, industry, website, notes, who added it (R89), Edit/Delete) at the top left; Contacts and Deals tables in panels below it; the merged timeline in a right-hand column.
