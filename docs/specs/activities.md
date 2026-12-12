# Activities and timelines

Part of the Accountable spec; the index is in `docs/spec.md`. Notes, calls and emails, follow-ups, and the timelines on each record's page.

See also: `deals.md` (R31) for the stage and status entries the app writes itself; `contacts.md` (R41) and `deals.md` (R42) for what deletes do to activities; `dashboard.md` (R65, R66) for follow-ups and recent activity.

## 2. Requirements

### Fields

- **R23 Activity**: type (note, call, email; required), description (required), occurred at (date and time; required, default now), contact and/or deal (at least one), follow-up date (optional), done (default false).

### Activities and timelines

- **R50** From a contact's or deal's page, "Log activity" opens a form for a note, call or email with an optional follow-up date.
- **R51** An activity logged from a deal is linked to the deal and its main contact (if any). One logged from a contact is linked to that contact only.
- **R52** Timelines show entries newest first, by occurred-at time:
  - Contact: activities linked to the contact, their own status changes, and every stage change of the deals where they're the main contact now, including changes made before they became the main contact.
  - Deal: activities linked to the deal, including its stage changes.
  - Organization: every entry from its contacts' and its deals' timelines, merged, without duplicates.
- **R53** Notes, calls and emails can be edited and deleted from the timeline. System entries (stage and status changes) can't be edited or deleted on their own.
- **R54** An activity with a follow-up date and not done is a *task*. It can be marked done (and undone) from the timeline and from the dashboard.

## 3. Data model

### activities

| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| type | text, not null | `note`, `call`, `email`, or system types `stage_change`, `status_change` |
| description | text, not null | for system entries, the generated text |
| occurred_at | text, not null | |
| contact_id | int FK, nullable | |
| deal_id | int FK, nullable | |
| follow_up_date | text | user types only |
| done | bool, not null | default false |
| created_at, updated_at | text | |
| created_by, updated_by | text FK → people, nullable | who added it and who last changed it (R88); empty for sample data |

A check keeps at least one of `contact_id` and `deal_id` set.

## 4. API

### Activities
- `POST /api/activities` — body includes `contact_id` and/or `deal_id`; if only `deal_id` is given, the backend adds the deal's main contact (R51)
- `PUT/DELETE /api/activities/{id}` — 409 for system entries
- `PATCH /api/activities/{id}/done` `{done}`
