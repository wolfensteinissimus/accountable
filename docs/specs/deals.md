# Deals

Part of the Accountable spec; the index is in `docs/spec.md`. Deals, their stages and probability, and what a stage change does.

See also: `records.md` for the table, forms and deletes; `pipeline.md` for the board and the order within a stage; `activities.md` for timelines; `design.md` (§5.1) for stage colors.

## 2. Requirements

### Table, fields and deletes

- **R17** In the Deals table, an open deal whose close date is before today is marked late (see Design §5.4).
- **R22 Deal**: name (required), organization, main contact, stage (required; default New), value in USD (required, ≥ 0), probability of close (0–100), close date.
- **R25** In the deal form, choosing an organization narrows the main-contact list to that organization's contacts (with an option to show all). Choosing a contact with an organization fills in the organization if it's empty.
- **R42** Deleting a deal deletes all its activities, including stage-change entries.

### Deal stages and probability

- **R30** Stages, in order, with their usual probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%. New, Qualified, Proposal and Negotiation are *open*; Won and Lost are *closed*.
- **R31** Any stage change, from the board or the edit form, goes through the same backend rule:
  1. probability is set to the new stage's usual probability (even if it was set by hand);
  2. a "Moved from {old} to {new}" timeline entry is created, linked to the deal and its main contact;
  3. if the new stage is Won or Lost, the close date becomes today;
  4. if the new stage is Won and the main contact's status isn't customer, it becomes customer, and a "Status changed from {old} to Customer" entry is created on the contact.

  When an edit changes the main contact and the stage together, "main contact" in steps 2 and 4 means the new one.
- **R32** Probability can be edited by hand in the deal form; that value is kept until the stage changes. If the form changes both the stage and the probability, the stage rule applies first and then the hand-set probability wins.
- **R33** A deal's close date can still be edited after it's won or lost; revenue counts in the month of that date.
- **R34** Status is never lowered automatically.
- **R35** A deal is *late* when it's open and its close date is before today.

## 3. Data model

### deals

| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| name | text, not null | |
| organization_id | int FK, nullable | set null on delete |
| contact_id | int FK → contacts, nullable | main contact; set null on delete |
| stage | text, not null | `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost` |
| value_cents | 64-bit int, not null | ≥ 0 |
| probability | int, not null | 0–100 |
| close_date | text | expected, or actual once closed |
| position | int, not null | order within its stage column, 0 at top |
| created_at, updated_at | text | |
| created_by, updated_by | text FK → people, nullable | who added it and who last changed it (R88); empty for sample data |

## 4. API

### Deals
- `GET /api/deals` — all, with organization and contact names and `is_late`
- `POST /api/deals` — a new deal goes to position 0 of its stage
- `GET/PUT/DELETE /api/deals/{id}`; a `PUT` that changes the stage applies R31
- `POST /api/deals/{id}/move` `{stage, index}` — board drag; applies R31 if the stage changes
- `GET /api/deals/{id}/timeline`
- `GET /api/deals/{id}/delete-impact` → `{activities}`

## 5.5 Screens

**Deals list**: columns Name, Organization, Contact, Stage, Value, Probability, Expected revenue, Close date. Late deals marked.
**Deal page**: header with name, stage badge, value; details panel (organization, main contact, probability, close date, expected revenue, who added it (R89)), a stage selector that applies R31; timeline on the right with "Log activity".
