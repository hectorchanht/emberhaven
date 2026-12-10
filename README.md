# Emberhaven

**JadeFall series (玉降系列)** — Emberhaven is one entry in the JadeFall series (series name first, game name after: `JadeFall 系列 — 營火 Emberhaven`). Shared canon, core monsters/elements, art bible and pixel-fx live at series level, not in this repo.

Live site files for https://emberhaven.dawnstudio.app/ — this repo is the deploy source.

**Pipeline (since 2026-11-30, G1):** Cloudflare Pages is git-connected to this repo; every push to `main` auto-deploys. To ship a new build: export the artifact, write the files into the local dist mirror, then push with

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py emberhaven <dist-dir> "<message>"

Do NOT direct-upload this project (pages-deploy-dir.py is rejected on git-connected projects).
Baseline commit = byte-identical snapshot of the live site on 2026-11-30.

## Difficulty doctrine: cozy exemption

Emberhaven is a cozy camp game with no failure state ("煮乜都唔會燶" — nothing ever burns). The Dawn difficulty doctrine (real top difficulty + player-adjustable) is **exempted for cozy genres** (board decision 2026-12-07, option 1, dawn-games listing audit). The page declares it with `<meta name="dawn:difficulty" content="exempt-cozy" />`; `tests/focus-lock.test.mjs` (iv) fails if the marker or the no-fail promise disappears. Adding a failure state (e.g. timed orders) means dropping the exemption and shipping a player-chosen difficulty selector whose top tier changes concrete numbers.
