# Bring the docs up to date with the tests

Source: `.planning/audits/drift-2026-12-29.md`, finding 9. Severity: low.

- `.github/workflows/tests.yml:1`: the comment leaves out the publish and game suites.
- Both READMEs: add how to run the tests, and name the game and publish suites.
- Add a short CLAUDE.md that points to the README rules (difficulty exemption, icon law, buttons, publish allowlist).

Done when: the docs name every suite that `npm test` runs.
