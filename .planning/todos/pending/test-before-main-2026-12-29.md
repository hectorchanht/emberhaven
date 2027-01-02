# Run the tests before a commit reaches main

Source: `.planning/audits/drift-2026-12-29.md`, finding 2. Severity: medium.

A push to `main` deploys at once; the tests run beside the deploy and cannot stop it. `tests.yml` already runs on
every branch push.

Suggestion: push a branch, wait for a green `tests` run, then fast-forward `main`. Write that in the README, or require
the check with branch protection.

Done when: a commit with a red `tests` run cannot reach `main`, or the README states the order.
