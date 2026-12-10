# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code. The findings are kept in `docs/changes/<branch name>/review.md`, each marked Important, other or nit, and later marked fixed or left with a reason, so `docs/IMPROVE.md` can see which mistakes repeat.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches spec.md and plan.md:** the change does what those documents say, with nothing missing and nothing extra. `plan.md` is the one in the current change's folder, `docs/changes/<branch name>/`.
- **Standards:** the change follows the coding standards in `docs/standards.md`.
- **Described by spec.md:** flag any code, in the change or that it touches, that does something `docs/spec.md` doesn't describe.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.