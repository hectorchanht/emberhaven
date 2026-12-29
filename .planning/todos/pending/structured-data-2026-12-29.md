# Add structured data to the page

Source: `.planning/audits/drift-2026-12-29.md`, finding 10. Severity: low.

Add one JSON-LD block (`VideoGame`) to `index.html`, with name, description, URL, image, languages and free price, taken
from the existing meta tags. Pin it in `tests/indexing.test.mjs`.

Done when: the block parses and the indexing test checks it.
