# Run screen-first.mjs in npm test

Source: `.planning/audits/drift-2026-12-29.md`, finding 3. Severity: medium.

The suite passes but nothing runs it. Add it to the `test` script in `tests/package.json`; CI follows.
First-screen controls are at the limit (25 of 25), so the next new control will need a decision.

Done when: the CI log shows the screen-first checks.
