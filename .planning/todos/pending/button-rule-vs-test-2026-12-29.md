# Make the button rule and its test agree

Source: `.planning/audits/drift-2026-12-29.md`, finding 5. Severity: medium.

The READMEs promise a failure for any button painted outside `.btn`. `tests/buttons.test.mjs:30` lists nine selectors.
Painted elsewhere today: tabs, language buttons, gather spots, sheet close, redeem buttons.

Either check every `button` with a named list of exceptions (a new button is then covered by default), or narrow the
README sentence to the nine.

Done when: an unlisted button with its own paint fails the test, or the README says it will not.
