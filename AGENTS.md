# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Read first

`docs/spec.md` is a short summary of the whole product as it stands today, with an index. Read it before anything else. The detail is in one file per area in `docs/specs/`, such as `docs/specs/deals.md`. Then read only the area files the current change touches; the index says which file holds each requirement (R31) and section (§5.3).

Together they are the spec, and the spec is the source of truth: when code and spec disagree, one of them is wrong.

## Changes

Each change to the product has its own folder, `docs/changes/<branch name>/`, named after the git branch it's built on. The folder holds that change's `intent.md` (what the change is for) and `plan.md` (how it gets built), and anything else the change produces, such as its review.

Read only the current change's folder: the one named after the branch you're on. The other folders are the history of past changes. They don't describe the product as it is now, so don't read them for that; the spec does. The first change, the MVP, is in `docs/changes/mvp/`.

A change updates the spec in the same change, so it describes the product as it will be once the change is merged: every area file the change affects, and `docs/spec.md` when the summary, the index or what's not in the product changes. Each fact lives in one file. A new area gets its own file in `docs/specs/` and a row in the index; requirement and section numbers are never reused or renumbered, because code and tests cite them. When the change alters a color, name, file or behaviour, search `docs/spec.md`, all of `docs/specs/` and the change's `plan.md` for the old wording and update every place that still describes it: a stale line elsewhere in the spec is the finding reviews keep catching.

## Where to find things

- `docs/spec.md`: summary of the whole product and index, first thing to read
- `docs/specs/<area>.md`: the detail of each area; read the ones the change touches
- `docs/changes/<branch name>/`: the current change's intent and plan
- `docs/TECH_STACK.md`: the stack
- `docs/standards.md`: the coding standards, for any code you write
- the brand skill (`.claude/skills/brand`): the look, for UI work
- `docs/review.md`: the review policy
- `docs/STATUS.md`: what's done so far

## Checks

Run `npm run check` before you call a piece of work done, and fix whatever it finds. It runs every check and fails if any fails:

- Prettier and ESLint (TypeScript, React Hooks and accessibility rules) for the frontend; ruff format and ruff check for the backend
- a cyclomatic complexity of at most 15 per function (ESLint's `complexity`, ruff's C901)
- tsc for the frontend and the end-to-end tests; ty for the backend
- gitleaks, for secrets in every commit and in the files git sees (the git-ignored `.env` is left out)
- every Playwright screenshot baseline exists for both Mac (`-darwin.png`) and Linux (`-linux.png`), so a baseline that only passes locally can't reach CI
- `npm test`, with unit test coverage of at least 80% on the backend and the frontend

`npm run check:quick` runs the same checks without the end-to-end tests, for a faster loop while working. `npm run format` fixes the formatting.

Hooks run some of these for you:

- **git pre-commit** (lefthook, installed by `npm install`): formats the staged files, then runs ESLint, ruff check, tsc, ty and gitleaks on the staged changes. No tests, so it stays quick.
- **Claude Code, at the end of each turn**: runs `npm run check:quick` and sends any failure back to fix. It blocks once, then lets the turn end.
- **Claude Code, before any edit**: refuses changes to `.env`, which holds the user's own keys. Ask the user to change it.
- **GitHub Actions, on every push to any branch** (`.github/workflows/ci.yml`): scans every commit with gitleaks first, then runs `npm run check`. If it fails, the Playwright report is uploaded with the run.

A local pass isn't the last word: GitHub's Linux runner is slower than a Mac and keeps its own screenshot baselines, and twice now something passed locally and failed there. Work that is pushed is done when its CI run passes.

Don't weaken a check to make it pass: no disabling a rule, lowering a limit or excluding code. Fix the code. If a rule doesn't suit this project, ask first.

At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md` to improve the harness.

Update `docs/STATUS.md` when you finish a piece of work
