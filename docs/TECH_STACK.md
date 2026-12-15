This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the team's data in Postgres on Supabase, using SQLAlchemy Core with no raw SQL and Alembic migrations that run at startup, and fills it with the sample data when the database is new. The same code runs on a SQLite file, which the tests and `npm run dev:local` use.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

Supabase provides sign-in (Supabase Auth, email and password, through supabase-js in the browser; the backend checks each token with PyJWT) and the database. The app is deployed to Render's free plan as one web service, with FastAPI serving the built frontend and the API (`render.yaml`).

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` resets the database to the sample data
- `npm run check` runs every check (formatting, linting, complexity, type checks, secrets, and the tests with coverage) and fails if any fails; `npm run check:quick` leaves out the end-to-end tests
- `npm run format` fixes the formatting

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.
