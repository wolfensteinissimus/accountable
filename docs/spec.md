# Spec: Accountable

This spec describes the whole of Accountable as it stands today: what it does, how it's built and how it looks. It is the source of truth for the product. Each change to the product updates this spec as part of the change, so the spec always describes the product as it will be once that change is merged. The stack is in `docs/TECH_STACK.md` and the look follows the brand skill (`.claude/skills/brand`).

This file is the summary and the index. The detail is in one file per area in `docs/specs/`, and those files are as much a part of the spec as this one.

Requirements are numbered (R1, R2, …) so tests and reviews can refer to them. Requirement and section numbers (§) are unique across the whole spec and stay the same whichever file they are in: the index below says where each one is.

---

## 0. The product

### Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for one salesperson, running on their own computer: a private Salesforce that does the everyday CRM essentials well, and feels sharp, modern and professional. No other systems are involved.

It has five sections: the **Dashboard** (the landing page, showing how sales are going), **Organizations**, **Contacts** (including leads and customers), **Deals**, and the **Pipeline** board. It keeps four kinds of record: organizations, contacts, deals and activities (notes, calls and emails, with follow-ups). It comes with a large set of realistic sample data, and every change is kept between restarts. It has a light mode, the default, and a dark mode, switched with a toggle on every page.

---

## Index

| Area file | Covers | Requirements | Sections |
|---|---|---|---|
| `docs/specs/architecture.md` | code layout, libraries, commands, data and API conventions, `/api/meta` | | §1, §3 and §4 conventions |
| `docs/specs/shell.md` | starting the app, saving, light and dark mode, navigation, routes | R1–R9 | §5.3 |
| `docs/specs/design.md` | fonts, color tokens, tone, formatting, shared components, accessibility | | §5.1, §5.2, §5.4, §5.6 |
| `docs/specs/records.md` | tables, forms, validation and delete confirmations shared by the three record types | R10–R15, R24, R43 | |
| `docs/specs/organizations.md` | organizations | R20, R40 | its parts of §3, §4, §5.5 |
| `docs/specs/contacts.md` | contacts and their status | R16, R21, R41 | its parts of §3, §4, §5.5 |
| `docs/specs/deals.md` | deals, stages, probability, the stage rule, late deals | R17, R22, R25, R30–R35, R42 | its parts of §3, §4, §5.5 |
| `docs/specs/pipeline.md` | the board, dragging, order within a stage | R70–R75 | its parts of §3, §5.5 |
| `docs/specs/activities.md` | notes, calls, emails, follow-ups, timelines | R23, R50–R54 | its parts of §3, §4 |
| `docs/specs/dashboard.md` | figures, charts, follow-up lists, recent activity | R60–R67 | its parts of §4, §5.5 |
| `docs/specs/sample-data.md` | the sample data | | §6 |
| `docs/specs/testing.md` | what the tests cover and how they run | | §7 |

§0 (the product) and §8 (not in the product) are in this file.

---

## 8. Not in the product

Accountable doesn't have: sign-in, user accounts or several users; following the device's own dark mode setting; phone layouts; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data. It runs only on the computer it's started on. Any of these can be added by a future change, which updates this spec.
