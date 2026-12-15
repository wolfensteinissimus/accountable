# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code. The findings are kept in `docs/changes/<branch name>/review.md`, each marked Important, other or nit, and later marked fixed or left with a reason, so `docs/IMPROVE.md` can see which mistakes repeat.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what those documents say, with nothing missing and nothing extra. The spec is `docs/spec.md` and the area files in `docs/specs/` that the change touches; the index in `docs/spec.md` says which. `plan.md` is the one in the current change's folder, `docs/changes/<branch name>/`.
- **Standards:** the change follows the coding standards in `docs/standards.md`.
- **Described by the spec:** flag any code, in the change or that it touches, that does something neither `docs/spec.md` nor an area file in `docs/specs/` describes. Flag any area file the change affects but doesn't update, any line elsewhere in the spec that the change makes stale, and an index in `docs/spec.md` that no longer matches the area files.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.