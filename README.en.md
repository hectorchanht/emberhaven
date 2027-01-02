# Emberhaven

**[繁體中文](README.md) | [English](README.en.md)**

**JadeFall series (玉降系列)** — Emberhaven is one entry in the JadeFall series (series name first, game name after: `JadeFall 系列 — 營火 Emberhaven`). Shared canon, core monsters/elements, art bible and pixel-fx live at series level, not in this repo.

Live site files for https://emberhaven.dawnstudio.app/ — this repo is the deploy source.

**Pipeline (since 2026-11-30, G1):** Cloudflare Pages is git-connected to this repo; every push to `main` auto-deploys. To ship a new build: export the artifact, write the files into the local dist mirror, then push with

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py emberhaven <dist-dir> "<message>"

Do NOT direct-upload this project (pages-deploy-dir.py is rejected on git-connected projects).
Baseline commit = byte-identical snapshot of the live site on 2026-11-30.

## Difficulty doctrine: cozy exemption

Emberhaven is a cozy camp game with no failure state ("煮乜都唔會燶" — nothing ever burns). The Dawn difficulty doctrine (real top difficulty + player-adjustable) is **exempted for cozy genres** (board decision 2026-12-07, option 1, dawn-games listing audit). The page declares it with `<meta name="dawn:difficulty" content="exempt-cozy" />`; `tests/focus-lock.test.mjs` (iv) fails if the marker or the no-fail promise disappears. Adding a failure state (e.g. timed orders) means dropping the exemption and shipping a player-chosen difficulty selector whose top tier changes concrete numbers.

## Icon law (conv-1771)

Camp surfaces show a sign and a number; the word is the control's accessible name and is printed one tap away. Tap a recipe, a decoration or a spirit for its detail sheet; the info button or the hint opens "how to play" (rules, current lesson, sign legend, camp log). The one text on a surface is the open panel's short title.

- Every sign comes from the shared [Dawn Glyph Lib](https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js) through `gl(id, word)`. A new sign is added to `hectorchanht/dawn-studio` first, then its version goes in the `?v=` of the script tag. If the lib is down or older than the id, `gl` prints the word.
- `tests/icon-law.test.mjs` plays the camp in four languages at 320x640 and fails on any visible word, nameless control or blank sign. `--file <html>` judges another build, `--live` the site. The fleet check is `lint.js games --only emberhaven` in agent-board.

## Buttons (conv-676)

One source, in the `<style>` of `index.html`: `.btn` plus one variant. `btn-solid` (with `btn-heart`, `btn-jade` or `btn-bronze` for the act) does something now, `btn-outline` opens or switches, `btn-dusk` and `btn-night` sit on the scene picture. Any other class on a button only places it. `tests/buttons.test.mjs` fails on a button painted elsewhere, or one whose fill and border do not show at 320px.

## Main button (Supercell gate, 2027-01-01)

`#cta` is docked at the bottom and does the next thing in one tap: serve > cook what the guest wants > gather what is short (`nextStep()`). Every step still works by hand; nothing is locked. Friendship is rose (`--heart`); red (`--danger`) only says "short of an ingredient". Pinned by `tests/main-button.test.mjs`.

## Save and starter pack

The camp is kept in `emberhaven.save` (shared Dawn Save, plus `.bak` and `.corrupt`); the old key `yinghuo-save-v1` is read once and never changed. The starter pack is the shared Dawn Pack, in the ⚙ sheet once the lessons are over. `tests/save-pack.test.mjs` pins it: old progress kept, a damaged save recovered, printed = given, sold once.
