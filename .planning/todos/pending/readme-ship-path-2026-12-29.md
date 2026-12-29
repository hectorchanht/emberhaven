# Correct the ship steps in both READMEs

Source: `.planning/audits/drift-2026-12-29.md`, finding 4. Severity: medium.

`README.md:11-15` and `README.en.md:11-15` point to a script, a venv and a mirror folder that were not on the Mac used
for the audit. First check whether another machine still uses the script. If it does, check that it keeps `tests/`,
`functions/` and `_routes.json`. If not, replace the step with the git route in use.

Done when: the documented command works, in both languages.
