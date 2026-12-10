# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change:
   - the review's findings, in `docs/changes/<branch name>/review.md`;
   - what the person corrected;
   - what the checks and CI caught (`gh run list --branch <branch name>`, and fix commits in `git log main..HEAD`).
2. Find the mistakes that have happened before. Compare with the past changes' `review.md` files and the fix commits on `main` (`git log main --grep=Fix`). Those are the only records, so read them for this and nothing else.
3. For a mistake that has happened twice, add the correction to `AGENTS.md` or `docs/review.md`, or suggest a change to `docs/standards.md` for the person to make. If a tool can catch it, add it to the checks (`scripts/check.mjs`) instead, and list it under Checks in `AGENTS.md`. Note mistakes seen once in the change's `review.md` so the next round can match them.
4. Remove anything out of date, including file names and paths in these docs: check that each one still exists, spelled the same way (Linux and CI are case-sensitive).
5. Improve this file, so that the next round makes a better change. Keep this as the last step.
