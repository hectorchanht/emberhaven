# Share the test setup between suites

Source: `.planning/audits/drift-2026-12-29.md`, finding 6. Severity: low. Clones 3 / 38 lines; the board's mark is 2.

Done 2027-01-01: `favicon`, `indexing` and `publish` share `tests/helpers/files.mjs`; `game` and `edges` share
`tests/helpers/camp.mjs`. Left: `buttons` and `icon-law`, which could use `tests/helpers/page.mjs`.

Move the local server, `--live` / `--file` handling and `check` from `buttons.test.mjs` and `icon-law.test.mjs` into one
helper in `tests/`, and the `ok` header of `favicon`, `indexing` and `publish` into the same file. `focus-lock`,
`screen-first` and `game` have their own variants; look at them too.

Do this before `f249850` reaches `origin/main`, or the board's dup-sweep goes red.

Done when: the sweep in a clean worktree reports 2 clones or fewer and `npm test` passes.
