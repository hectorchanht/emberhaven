# Fix the nine known gameplay bugs

Source: `.planning/audits/drift-2026-12-29.md`, finding 1, and `.planning/audits/coverage-2026-12-29.md`
(6 to 9). Severity: high.

1. Two quick taps on Serve use two dishes and pay twice for one guest: `serve()` does not check `S.visitor.served`.
2. Sleep within 1.6 s of serving: the new day does not lock the view.
3. Reload within 1.6 s of serving loses the jade gift: it is added in a timer, after the save.
4. Cook, gather, reload within 0.9 s loses the ingredients: the cost is paid at once, the dish arrives in a timer.
5. Warmth 3+ gives the extra heart for any dish; the text says favourites only. Decide which one is right.
6. The lesson pulse is never switched off: nothing removes the `teach` class.
7. Opening the pulsing tab leaves the pulse on the tab: `switchTab()` does not call `applyTeach()`.
8. The hint is not redrawn when a guest arrives: `arrive()` does not call `renderHint()`.
9. With all four decorations built, the kappa and the oni never visit again: `pickVisitor()` always takes the first
   decoration whose spirit fits the part of the day. Highest value of the nine: it ends two friendships for good.

Code: `index.html:1283` (cook), `index.html:1448` (serve), `index.html:1366` (guest choice), `index.html:1514` (pulse).

Done when: each `known()` in `tests/game.test.mjs` is a plain `check()` and `npm test` passes.
