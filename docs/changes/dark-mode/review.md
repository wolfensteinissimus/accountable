# Review: dark mode

Against `docs/review.md`, comparing the branch with `main`.

## Important

1. **The Linux screenshot baselines are missing.** `e2e/light-screenshots.spec.ts-snapshots/` holds only the Mac (`-darwin.png`) baselines. CI runs on Linux, where a missing baseline fails `toHaveScreenshot`, so `npm run check` fails on every push. `plan.md` (Phase 0, step 4) said to commit both sets.
   *Status: fixed.* The Linux baselines came from CI run [48667126025](https://github.com/wolfensteinissimus/accountable/actions/runs/48667126025), on a temporary branch that held the plan's commit plus only the Phase 0 test files. The Mac baselines pass on that code 5/5, so it is the app before dark mode. The branch has since been deleted; the run stays on GitHub.
   *Harness:* the second time something passed on a Mac and failed on GitHub's runner (the first: the board reorder race, `49f4f4c`). `npm run check` now fails on any baseline that lacks its other platform (`scripts/check-baselines.mjs`). `AGENTS.md` says pushed work is done when its CI run passes.

## Other

2. **Git history can't show that the light-mode baselines came before any CSS changed.** The plan says each phase gets its own commit so the review can check this. The branch has one build commit holding everything.
   *Status: partly addressed by 1.* The CI run linked under 1 shows the Linux baselines coming from the code before dark mode. Seen once (the MVP committed phase by phase), so there's no harness change. How commits are made is the person's call.

## Nits

3. **Spec §5.5 still said the lost bars in the Won/Lost chart are "Midnight-35%".** In dark mode they are `--lost` (`#3D5660`).
   *Status: fixed* (§5.5 now names `--lost`).
   *Harness:* the third time a doc was left describing something the change altered (plan file names in `a721fc1`, the plan's coverage table in `5546d90`). `AGENTS.md` now says to search the spec and plan for the old wording.

## Found by CI after the review

4. **Two end-to-end tests failed on GitHub's runner and passed on a Mac** (run 48667902205, the first CI run that reached them on this branch).
   - `dark-mode.spec.ts` looked for the heading "Pipeline" by substring. If the click hadn't navigated yet, it found the dashboard's "Pipeline" and "Pipeline funnel" headings.
   - `pipeline.spec.ts` scrolled the board to the end before its cards had loaded. The drop then landed near the window's edge, where the board scrolls under the pointer.

   *Status: fixed.* The heading is matched as the exact level-1 title. `scrollBoardToEnd` waits for the cards first.
   *Harness:* the board race is the second of its kind (`49f4f4c`: reading cards before the board loaded). Suggested for `docs/standards.md` (the person's call): "In end-to-end tests, wait for the data to show before acting on the page, and match roles by exact name or level." `AGENTS.md` already says pushed work is done when CI passes, which is what caught it.
