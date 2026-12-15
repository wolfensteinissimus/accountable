# Deployment

Part of the Accountable spec; the index is in `docs/spec.md`. How Accountable runs on the web, on Render and Supabase.

See also: `architecture.md` (§1) for the settings, the commands and what happens at startup; `sign-in.md` (R86) for the Supabase Auth settings.

## 2. Requirements

- **R100** Accountable runs on Render's free plan as one web service: FastAPI serves the API and the built frontend, so the browser sees one origin, at the service's `onrender.com` address.
- **R101** `render.yaml` describes the service. `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are named there without values (`sync: false`) and entered in Render.
- **R102** Migrations run when the app starts, before it answers any request. If one fails, the app doesn't start, nothing from that migration is kept, and Render leaves the previous version running.
- **R103** `npm run build` and then `npm start` run the built app on your own computer the way Render runs it: the same code, build and start commands, signed in against Supabase. Only the address and port differ.

## 9. Deployment

### Render

- One web service: `plan: free`, `runtime: python`. The build installs the Python and Node packages and runs `npm run build`; the start command is `npm start`. Render's Python environment includes uv, because the repo has a `uv.lock`, and Node.
- `render.yaml` also sets `ACCOUNTABLE_TIMEZONE`, which isn't a secret, and the Node and Python versions.
- The health check is `/`, which serves the frontend without anyone signed in. No API route is opened for it.
- The app listens on `0.0.0.0` and the port Render gives it in `PORT`, and accepts requests for the host name in `RENDER_EXTERNAL_HOSTNAME`, which Render sets. Render provides HTTPS.

### Serving the frontend

- Any address outside `/api` that isn't a built file answers with `index.html`, so a refresh on `/deals/12` works. A missing file under `/assets/` gives 404, and so does an unknown address under `/api` for someone signed in; neither gives the page.
- Built assets have their content's hash in their names and are cached for a year. `index.html` isn't cached, so a new version is picked up on the next load.

### Supabase

- `DATABASE_URL` is the **session pooler** connection string (port 5432) from Supabase's Connect panel. The direct connection needs IPv6, which Render doesn't offer.
- The tables live in a Postgres schema of their own, `accountable`, never in `public`. Supabase's data API serves `public` to anyone holding the publishable key, and doesn't serve `accountable`, so the only way to the data is through the backend.

### Limits of the free plans

- Render stops a free service after 15 minutes without requests. The next visit waits about a minute while it starts.
- Supabase pauses a free project after a week with too little activity. Someone then has to resume it in Supabase's dashboard. Until they do, nobody can sign in.
