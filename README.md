# Emberhaven

**[繁體中文](README.md) | [English](README.en.md)**

**JadeFall 系列（玉降系列）** — Emberhaven 是 JadeFall 系列其中一作（系列名在前，遊戲名在後：`JadeFall 系列 — 營火 Emberhaven`）。共用的 canon、核心怪物／元素、art bible 及 pixel-fx 均存放於系列層級，不在本 repo。

https://emberhaven.dawnstudio.app/ 的線上網站檔案 — 本 repo 即 deploy 來源。

**Pipeline（自 2026-11-30 起，G1）：** Cloudflare Pages 已透過 git 連接本 repo；每次 push 到 `main` 即自動 deploy。要發佈新 build：匯出 artifact，把檔案寫入本機 dist mirror，然後以下列指令 push

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py emberhaven <dist-dir> "<message>"

切勿直接上傳到此 project（git 連接的 project 會拒絕 pages-deploy-dir.py）。
Baseline commit = 2026-11-30 線上網站的 snapshot，逐 byte 相同。

## 難度原則：cozy 豁免

Emberhaven 是沒有失敗狀態的 cozy 營地遊戲（「煮乜都唔會燶」— 煮甚麼都不會燒焦）。Dawn 的難度原則（真正的最高難度 + 玩家可調）對 **cozy 類型予以豁免**（board 決定 2026-12-07，選項 1，dawn-games listing audit）。頁面以 `<meta name="dawn:difficulty" content="exempt-cozy" />` 宣告此事；若該標記或「不會失敗」的承諾消失，`tests/focus-lock.test.mjs`（iv）便會失敗。一旦加入失敗狀態（例如限時訂單），即須放棄豁免，並提供由玩家選擇的難度選單，其最高級別須改變具體數值。

## Icon law（conv-1771）

營地的各個介面只顯示圖示及數字；文字是該控制項的 accessible name，按一下才會印出。按食譜、裝飾或精靈可開啟其詳情頁；按資訊按鈕或提示可開啟「玩法」（規則、目前課程、圖示說明、營地日誌）。介面上唯一的文字是已開啟面板的短標題。

- 所有圖示均透過 `gl(id, word)` 取自共用的 [Dawn Glyph Lib](https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js)。新圖示先加入 `hectorchanht/dawn-studio`，再把其版本寫入 script tag 的 `?v=`。若 lib 無法載入，或版本舊於該 id，`gl` 會改為印出文字。
- `tests/icon-law.test.mjs` 以四種語言在 320x640 遊玩營地，遇到任何可見文字、無名控制項或空白圖示即失敗。`--file <html>` 檢查另一個 build，`--live` 檢查線上網站。整個 fleet 的檢查為 agent-board 內的 `lint.js games --only emberhaven`。

## 按鈕（conv-676）

單一來源，位於 `index.html` 的 `<style>`：`.btn` 加一個 variant。`btn-solid`（按動作配 `btn-heart`、`btn-jade` 或 `btn-bronze`）表示立即執行，`btn-outline` 表示開啟或切換，`btn-dusk` 及 `btn-night` 置於場景圖之上。按鈕上的其他 class 只負責位置。若有按鈕在別處上色，或其填色及邊框在 320px 下看不見，`tests/buttons.test.mjs` 便會失敗。

## 主掣（Supercell gate，2027-01-01）

`#cta` 常駐底部，一撳做下一件事：端菜 > 煮客人想食之菜 > 採所欠材料（`nextStep()`）。各步仍可自行操作，不鎖進度。友情心色為玫紅 `--heart`，紅 `--danger` 只表示材料不足。`tests/main-button.test.mjs` 守住。

## 存檔與新手禮包

營地存於 `emberhaven.save`（共用 Dawn Save，另有 `.bak` 及 `.corrupt`）；舊鍵 `yinghuo-save-v1` 只讀一次，不改動。新手禮包用共用 Dawn Pack，位於 ⚙，教學完成後出現。`tests/save-pack.test.mjs` 守住：舊進度保留、壞檔有備份、印出等於實發、只可買一次。
