# Sign-in, people and the user menu

Part of the Accountable spec; the index is in `docs/spec.md`. Who can use Accountable, how they sign in and out, how records show who added them, and the menu under your initials.

See also: `architecture.md` (§1) for the settings; `shell.md` for the theme (R7, R8) and the top bar (§5.3); `testing.md` for how the tests sign in without Supabase.

## 2. Requirements

### Signing in and out

- **R80** Signed out, every address shows the sign-in screen and nothing else of the app. The address stays as it is, so signing in opens the page that was asked for.
- **R81** People sign in with an email and password, checked by Supabase Auth. When it fails, the screen says why and keeps the email:
  - wrong email or password: "That email and password don't match. Check them and try again." It never says which one was wrong;
  - too many tries: "Too many tries. Wait a few minutes and try again.";
  - Supabase can't be reached: "Couldn't reach the sign-in service. Check your internet connection and try again."
- **R82** Every route under `/api` refuses a request without a valid token, with 401 and no data. There are no exceptions, `/api/meta` included. FastAPI's own documentation pages (`/docs`, `/redoc`, `/openapi.json`) are turned off.
- **R83** The backend checks the token on every request and takes the person from it. Nothing in the address, the body or any other header can say who someone is.
- **R84** A session is kept in the browser and renewed by itself, so people stay signed in after a refresh and after closing the browser. When it ends, or the API answers 401, the sign-in screen appears with "Your session has ended. Sign in again."
- **R85** "Sign out" in the user menu ends the session in this browser, in all its tabs, and leaves the person's other devices signed in. It clears everything the app has loaded, so the next person to sign in there sees nothing left over. It works even when Supabase can't be reached.
- **R86** There's no sign-up page. People are added in Supabase's dashboard, where new sign-ups and anonymous sign-ins must be turned off: the publishable key is visible to anyone who opens the app, and with sign-ups on it's enough to make an account.

### People

- **R87** A person's name comes from their email, and there's nowhere to set it. The backend works it out, in one place:
  - take the part before the `@`, without anything from a `+` on;
  - split it at `.`, `_` and `-`, and capitalize each part: `priya.shah@acme.com` is "Priya Shah";
  - with no separator, use it as it is: `priya@acme.com` is "priya".

  Initials are the first letters of the first and last words, in capitals: "PS", or "P" for a single word.
- **R88** Each organization, contact, deal and activity records who added it and who last changed it.
  - Who last changed it is set whenever `updated_at` is, to the person making the request.
  - Entries the app writes itself (stage and status changes) are added by the person whose change caused them. A contact who becomes a customer through R31 was last changed by that person too.
  - Sample data was added by nobody, and shows "Sample data" in place of a name. So does anything already in a local database from before sign-in existed.
  - Someone removed from Supabase keeps their name on their records.
- **R89** Who added a record is shown:
  - on an organization's, contact's or deal's page, in the details panel: "Added by Priya Shah, 12 Mar 2026", and "Last changed by Tom Reed, 14 Mar 2026" once it has been changed: that is, saved later than it was added, or saved by someone other than the person who added it. A sample record shows "Sample data, 12 Mar 2026" instead of the "Added by" line;
  - on every timeline entry, and in the dashboard's recent activity.

  The record tables and the board's cards don't show it.

### Working together

- **R110** Everyone signed in sees and can change the same records.
- **R111** Other people's changes appear when a page is opened and when the browser window comes back into focus. They aren't pushed to a page that's already open.
- **R112** If two people edit the same record at once, the last one to save wins.

## 3. Data model

### people

| Column | Type | Notes |
|---|---|---|
| id | text PK | the person's id in Supabase Auth, from the token |
| email | text, not null | from the token |

A person is added the first time they make a request, and their email is updated when the token's has changed. The name isn't stored; it's worked out from the email (R87). No passwords or tokens are stored.

Organizations, contacts, deals and activities each have `created_by` and `updated_by`, which point to `people` and are empty for sample data.

## 4. API

- Every request carries `Authorization: Bearer <access token>`.
- The backend checks the token's signature against the project's public keys (`<SUPABASE_URL>/auth/v1/.well-known/jwks.json`), accepting only ES256 and RS256. It also checks the issuer (`<SUPABASE_URL>/auth/v1`), the audience (`authenticated`) and the expiry, and that the token has a person's id and an email.
- The public keys are kept in memory and fetched again when a token names a key that isn't there, at most once a minute. A request doesn't otherwise call Supabase Auth, so someone removed in Supabase can still use the API until their current token expires, an hour by default.
- A missing, expired or wrong token gives 401. If the public keys can't be fetched, the answer is 503, so nobody is signed out by a network fault.
- `GET /api/me` → `{name, email}`, the person signed in.
- Organizations, contacts, deals and activities are returned with `created_by` and `updated_by` as names ready to show, "Sample data" included.

The frontend signs in and renews the session with Supabase's own client library. It uses that library only for sign-in: all data goes through `/api`.

## 5.5 Screens

**Sign-in screen**
- One panel, 400 px wide, centered on the page background, with no rail and no top bar. From the top: the Accountable mark, the title "Sign in to Accountable" (28/600), Email, Password, a full-width Sea Green "Sign in" button, and a muted line: "Need an account? Ask the person who runs Accountable for your team."
- Both fields have labels and the right `autocomplete` values, so password managers fill them in. Enter submits. While it's checking, the button is disabled and reads "Signing in…".
- An error appears above the button in `--alert-text`, and is announced to screen readers.
- It follows the theme in force (R8). The theme can't be changed here, because the menu needs someone signed in.
- While a saved session is being checked, the page shows only its background, so the sign-in screen never flashes up for someone who's signed in.

**User menu**
- A round 36 px button at the right end of the top bar with your initials (600 weight, Midnight on Sea Green). Its accessible name is "Your account, Priya Shah".
- It opens a menu panel, 240 px wide, aligned to its right edge:
  - your name (14/600) with your email under it, muted;
  - "Theme", with three choices, each with a Lucide icon: Light (Sun), Dark (Moon) and System (Monitor). The one in force has a check mark. Choosing one applies it at once and leaves the menu open;
  - "Sign out", with a LogOut icon.
- The groups are set apart by spacing, with no lines between them. The menu works by keyboard: Enter or Space opens it, the arrow keys move, and Escape closes it and returns to the button.
