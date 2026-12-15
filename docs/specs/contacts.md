# Contacts

Part of the Accountable spec; the index is in `docs/spec.md`. People, including leads and customers.

See also: `records.md` for the table, forms and deletes; `deals.md` (R31, R34) for how winning a deal changes a contact's status; `activities.md` for timelines; `design.md` (§5.1) for status colors.

## 2. Requirements

- **R16** Contacts has a status filter: All, Lead, Qualified, Customer, with the count for each.
- **R21 Contact**: name (required), email, phone, job title, organization, status (lead, qualified, customer; default lead).
- **R41** Deleting a contact deletes the activities that belong to the contact only (no deal), and clears the contact from activities that also belong to a deal. Deals where they were the main contact are kept with no main contact.

## 3. Data model

### contacts

| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| name | text, not null | |
| email, phone, job_title | text | |
| organization_id | int FK → organizations, nullable | set null on delete |
| status | text, not null | `lead`, `qualified`, `customer` |
| created_at, updated_at | text | |
| created_by, updated_by | text FK → people, nullable | who added it and who last changed it (R88); empty for sample data |

## 4. API

### Contacts
- `GET /api/contacts` — all, with organization name; optional `?status=`
- `POST`, `GET/PUT/DELETE /api/contacts/{id}`; `GET` includes organization and deals where they're the main contact
- `GET /api/contacts/{id}/timeline`
- `GET /api/contacts/{id}/delete-impact` → `{activities_deleted, activities_kept, deals_unlinked}`

## 5.5 Screens

**Contacts list**: status filter as a segmented control with counts above the table; columns Name, Organization, Job title, Email, Phone, Status.
**Contact page**: details panel with status badge, organization link and who added it (R89); their deals in a small table; timeline on the right with "Log activity".
