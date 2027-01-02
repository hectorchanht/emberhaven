# Fix the ten known gameplay bugs

Source: `.planning/audits/drift-2026-12-29.md`, finding 1, and `.planning/audits/coverage-2026-12-29.md`
(6 to 9), `.planning/audits/coverage-2027-01-01.md` (10 to 12). Severity: high.
1 and 8 are fixed in the product since 2027-01-01.

1. FIXED. Two quick taps on Serve use two dishes and pay twice for one guest: `serve()` does not check `S.visitor.served`.
2. Sleep within 1.6 s of serving: the new day does not lock the view.
3. Reload within 1.6 s of serving loses the jade gift: it is added in a timer, after the save.
4. Cook, gather, reload within 0.9 s loses the ingredients: the cost is paid at once, the dish arrives in a timer.
5. Warmth 3+ gives the extra heart for any dish; the text says favourites only. Decide which one is right.
6. The lesson pulse is never switched off: nothing removes the `teach` class.
7. Opening the pulsing tab leaves the pulse on the tab: `switchTab()` does not call `applyTeach()`.
8. FIXED. The hint is not redrawn when a guest arrives: `arrive()` does not call `renderHint()`.
9. With all four decorations built, the kappa and the oni never visit again: `pickVisitor()` always takes the first
   decoration whose spirit fits the part of the day. Highest value of the nine: it ends two friendships for good.
10. Reload within 1.6 s of serving: the guest is kept as `served:true` with no timer, so they never leave by themselves
    and the main button is dead until the next part of the day. Fix it together with 3.
11. Two tabs: `saveGame()` writes every field of its own copy, so an old tab wipes what the other one earned.
12. Keyboard: `renderHotspots()` rebuilds the spots on every gather and every second while one rests, so focus is lost.

Code: `cook()`, `serve()`, `pickVisitor()`, `applyTeach()`, `loadGame()`, `saveGame()`, `renderHotspots()` in `index.html`.

Done when: each `known()` in `tests/game.test.mjs` and `tests/edges.test.mjs` is a plain `check()` and `npm test` passes.
