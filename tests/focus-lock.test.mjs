// Emberhaven seam tests — GAME FOCUS LOCK + no mid-round interruption (audit 2026-12-07).
// Fails if broken:
//   (i)   the lock toggle is present (scene top-right, >=44px hit, >=22px icon) and its icon swaps on tap
//   (ii)  while locked the surface does not scroll / shift, and a clock day/night rollover puts
//         nothing over the play surface (no #ceremony overlay, no toast)
//   (iii) a round start (boot, new day) sets locked; the requested day-end card (Sleep) releases it,
//         the new day re-locks; a manual unlock is respected until then
//   (iv)  difficulty: cozy genre EXEMPT (board decision 2026-12-07, option 1 "exempt cozy genres").
//         Pinned: the page declares <meta name="dawn:difficulty" content="exempt-cozy">, the no-fail
//         promise (cook note) is still shown, and both READMEs record the exemption. Adding a
//         failure state or dropping the marker must come with a real difficulty selector instead.
// plus: the lock is the ONE shared lib loaded by URL (served copy MD5-pinned), the page carries no vendored copy,
//       and when the shared URL fails the corner says so (red "!") instead of a silent game with no lock.
//
//   node tests/focus-lock.test.mjs            local (static server on the repo)
//   node tests/focus-lock.test.mjs --live     https://emberhaven.dawnstudio.app/ (+ live MD5 == repo, screenshots)
//   BASE=https://<preview>.pages.dev/ node tests/focus-lock.test.mjs --live   (preview gate before main)
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const LIVE_URL = process.env.BASE || "https://emberhaven.dawnstudio.app/";
const SHARED_URL = "https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js";
const VENDOR_MD5 = /* the served shared lib */ "fd113e641c27d4d26cdbea4f57fedc34"; // DawnFocusLock 1.0.0
const md5 = (b) => createHash("md5").update(b).digest("hex");

let failed = 0, passed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}

const LIB_BODY = Buffer.from(await (await fetch(SHARED_URL, { cache: "no-store" })).arrayBuffer());
check("shared lib served at " + SHARED_URL + " + MD5 pinned", md5(LIB_BODY) === VENDOR_MD5, md5(LIB_BODY));
check("repo carries no vendored lock copy", !/vendor\/dawn-focus-lock/.test(readFileSync(join(ROOT, "index.html"), "utf8")) && !existsSync(join(ROOT, "vendor", "dawn-focus-lock.js")));

let base, server;
if (LIVE) {
  base = LIVE_URL;
  const live = Buffer.from(await (await fetch(LIVE_URL, { cache: "no-store" })).arrayBuffer());
  const repo = readFileSync(join(ROOT, "index.html"));
  check("live index.html MD5 == repo", md5(live) === md5(repo), `live ${md5(live)} repo ${md5(repo)}`);
  check("live page carries no vendored lock copy", !/vendor\/dawn-focus-lock/.test(live.toString("utf8")));
} else {
  const types = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };
  server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = join(ROOT, p);
    if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
  }).listen(0);
  base = `http://127.0.0.1:${server.address().port}/`;
}

const browser = await chromium.launch();

async function open(sharedMode) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (sharedMode === "missing") await page.route(SHARED_URL, (r) => r.fulfill({ status: 404, body: "" }));
  if (sharedMode === "served") await page.route(SHARED_URL, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: LIB_BODY }));
  await page.goto(base, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => window.EMBERHAVEN && window.EMBERHAVEN.lock());
  // the scene enters with a 0.6s scale(.992) animation; measure after it settles
  await page.waitForFunction(() => document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.id === "scene").every((a) => a.playState === "finished"));
  return { ctx, page, errors };
}

const lockState = (page) => page.evaluate(() => {
  const b = document.getElementById("btn-lock");
  return { state: b.getAttribute("data-state"), icon: b.querySelector("svg").getAttribute("data-state"), pressed: b.getAttribute("aria-pressed"), locked: window.EMBERHAVEN.lock().locked() };
});
const overlayShown = (page) => page.evaluate(() => ({ ceremony: !document.getElementById("ceremony").hidden, toast: document.getElementById("toast").classList.contains("show") }));

async function suite(label, sharedMode) {
  console.log(`\n[${label}]`);
  const { ctx, page, errors } = await open(sharedMode);

  // (i) present, sized, placed, icon swaps on tap
  const box = await page.locator("#btn-lock").boundingBox();
  const icon = await page.locator("#btn-lock svg").boundingBox();
  const scene = await page.locator("#scene").boundingBox();
  check("(i) lock toggle present on the scene", (await page.locator("#scene > #btn-lock").count()) === 1);
  check("(i) hit area >= 44x44", box && box.width >= 44 && box.height >= 44, JSON.stringify(box));
  check("(i) icon >= 22px", icon && icon.width >= 22 && icon.height >= 22, JSON.stringify(icon));
  check("(i) top-right corner of the scene", box && box.y - scene.y < 12 && scene.x + scene.width - (box.x + box.width) < 12, JSON.stringify({ box, scene }));
  const sleep = await page.locator("#btn-sleep").boundingBox();
  const hint = await page.locator("#hint").boundingBox();
  const overlap = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  check("(i) lock does not cover Sleep or the hint", !overlap(box, sleep) && !overlap(box, hint), JSON.stringify({ box, sleep, hint }));
  // the three corner pieces stay apart in every language (EN has the widest Sleep label)
  for (const vw of [390, 360]) {
    await page.setViewportSize({ width: vw, height: 844 });
    for (const l of ["zh", "en", "ja", "ko"]) {
      const r = await page.evaluate((l) => {
        document.querySelector(`[data-lang="${l}"]`).click();
        const g = (id) => { const x = document.getElementById(id).getBoundingClientRect(); return { x: x.left, y: x.top, width: x.width, height: x.height }; };
        return { hint: g("hint"), sleep: g("btn-sleep"), lock: g("btn-lock"), berry: (() => { const x = document.querySelector('.hotspot[data-node="berry"] .ring').getBoundingClientRect(); return { x: x.left, y: x.top, width: x.width, height: x.height }; })() };
      }, l);
      check(`(i) ${vw}px ${l}: hint leaves the berry ring (tutorial step 1) clear`, !overlap(r.hint, r.berry), JSON.stringify({ hint: r.hint, berry: r.berry }));
      check(`(i) ${vw}px ${l}: hint / Sleep / lock do not overlap`, !overlap(r.hint, r.sleep) && !overlap(r.hint, r.lock) && !overlap(r.sleep, r.lock), JSON.stringify(r));
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.querySelector('[data-lang="zh"]').click());

  // (iii) boot is a round start
  const s0 = await lockState(page);
  check("(iii) round start (boot) sets locked", s0.locked && s0.state === "locked" && s0.icon === "locked" && s0.pressed === "true", JSON.stringify(s0));

  await page.locator("#btn-lock").tap();
  const s1 = await lockState(page);
  check("(i) one tap -> unlocked, icon swaps", !s1.locked && s1.icon === "unlocked" && s1.pressed === "false", JSON.stringify(s1));
  await page.locator("#btn-lock").tap();
  const s2 = await lockState(page);
  check("(i) tap again -> locked, icon swaps back", s2.locked && s2.icon === "locked", JSON.stringify(s2));
  check("(i) lang switch relabels the toggle", await page.evaluate(() => { document.querySelector('[data-lang="en"]').click(); return /locked/i.test(document.getElementById("btn-lock").getAttribute("aria-label")); }));

  // (ii) while locked nothing scrolls or shifts
  const rect = () => page.evaluate(() => ({ sy: scrollY, sx: scrollX, scene: JSON.stringify(document.getElementById("scene").getBoundingClientRect()) }));
  const before = await rect();
  const blocked = await page.evaluate(() => {
    const sc = document.getElementById("scene");
    const t = new Touch({ identifier: 1, target: sc, clientX: 200, clientY: 120 });
    const tm = new TouchEvent("touchmove", { touches: [t], targetTouches: [t], changedTouches: [t], bubbles: true, cancelable: true });
    sc.dispatchEvent(tm);
    const wh = new WheelEvent("wheel", { deltaY: 600, bubbles: true, cancelable: true });
    sc.dispatchEvent(wh);
    window.scrollTo(0, 500); document.documentElement.scrollTop = 500;
    return { touch: tm.defaultPrevented, wheel: wh.defaultPrevented, htmlOverflow: getComputedStyle(document.documentElement).overflow };
  });
  await page.mouse.wheel(0, 800);
  await page.waitForTimeout(150);
  const after = await rect();
  check("(ii) touchmove on the scene is blocked while locked", blocked.touch);
  check("(ii) wheel on the scene is blocked while locked", blocked.wheel);
  check("(ii) page overflow hidden while locked", blocked.htmlOverflow === "hidden", blocked.htmlOverflow);
  check("(ii) page did not scroll, scene did not shift", after.sy === 0 && after.sx === 0 && after.scene === before.scene, JSON.stringify({ before, after }));

  // (ii) clock rollover: evening -> night, then night -> morning, nothing over the surface
  await page.evaluate(() => { const S = window.EMBERHAVEN.state(); S.phase = 2; S.phaseT = PHASE_LEN - 1; });
  await page.waitForFunction(() => window.EMBERHAVEN.state().phase === 3, null, { timeout: 4000 });
  await page.waitForTimeout(200);
  const night = await overlayShown(page);
  check("(ii) night rollover: no toast, no overlay", !night.toast && !night.ceremony, JSON.stringify(night));
  check("(ii) night rollover goes to the log", await page.evaluate(() => document.getElementById("log").textContent.length > 0));

  // manual unlock mid-day is respected until the next day re-locks
  await page.locator("#btn-lock").tap();
  check("(iii) manual unlock mid-round respected", !(await lockState(page)).locked);
  const day0 = await page.evaluate(() => window.EMBERHAVEN.state().day);
  await page.evaluate(() => { const S = window.EMBERHAVEN.state(); S.today.dishes = 2; S.phaseT = PHASE_LEN - 1; });
  await page.waitForFunction((d) => window.EMBERHAVEN.state().day === d + 1, day0, { timeout: 4000 });
  await page.waitForTimeout(200);
  const morn = await overlayShown(page);
  check("(ii) day rollover on the clock: no #ceremony overlay, no toast", !morn.ceremony && !morn.toast, JSON.stringify(morn));
  check("(ii) day rollover harvest goes to the log", await page.evaluate(() => /2/.test(document.getElementById("log").textContent)));
  check("(iii) new day (clock) re-locks", (await lockState(page)).locked);

  // requested day end (Sleep): card allowed, lock releases for it, new day re-locks
  await page.evaluate(() => { window.EMBERHAVEN.state().tutDone = true; window.EMBERHAVEN.state().tut = 5; });
  await page.locator("#btn-sleep").tap();
  const cer = await overlayShown(page);
  check("(iii) Sleep (player asked) shows the harvest card", cer.ceremony);
  check("(iii) round end (harvest card) releases the lock", !(await lockState(page)).locked);
  await page.waitForFunction(() => document.getElementById("ceremony").hidden, null, { timeout: 6000 });
  check("(iii) next day start re-locks after the card", (await lockState(page)).locked);

  check("no page errors", errors.length === 0, errors.join(" | "));
  if (LIVE && label === "live") {
    const dir = join(ROOT, "tests", "screenshots"); mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: join(dir, "live-390x844-locked.png") });
    await page.locator("#btn-lock").tap();
    await page.screenshot({ path: join(dir, "live-390x844-unlocked.png") });
    console.log("  screenshots -> tests/screenshots/live-390x844-*.png");
  }
  await ctx.close();
}

// shared URL down: no silent half-game — the corner shows a red "!" (tap reloads), no page error
async function missingCheck() {
  console.log("\n[shared URL missing]");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route(SHARED_URL, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => !!window.EMBERHAVEN, null, { timeout: 8000 }).catch(() => {});
  const m = await page.evaluate(() => { const b = document.getElementById("btn-lock"); if (!b) return null; const r = b.getBoundingClientRect();
    return { missing: b.getAttribute("data-dfl-missing"), text: b.textContent.trim(), w: r.width, h: r.height, right: innerWidth - r.right, top: r.top }; });
  check("shared URL missing → corner shows the red \"!\" (no silent game without a lock)", !!m && m.missing === "true" && m.text === "!" && m.w >= 43.5 && m.top < 200 && m.right < 80, JSON.stringify(m));
  check("shared URL missing → no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

if (LIVE) await suite("live", "live");
else { await missingCheck(); await suite("shared URL served", "served"); }

console.log("\n[difficulty]");
{
  const html = LIVE ? Buffer.from(await (await fetch(LIVE_URL, { cache: "no-store" })).arrayBuffer()).toString("utf8") : readFileSync(join(ROOT, "index.html"), "utf8");
  const meta = (html.match(/<meta name="dawn:difficulty" content="([^"]+)"/) || [])[1];
  check("(iv) page declares the cozy difficulty exemption (dawn:difficulty = exempt-cozy)", meta === "exempt-cozy", String(meta));
  check("(iv) exemption holds only while the no-fail promise is shown (cook_note 煮乜都唔會燶)", /cook_note:"煮乜都唔會燶"/.test(html) && /id="cook-note">煮乜都唔會燶</.test(html));
  // README.md is Traditional Chinese (the default a visitor sees), README.en.md English; both keep the record.
  for (const [file, heading] of [["README.md", /^## 難度原則：cozy 豁免$/m], ["README.en.md", /^## Difficulty doctrine: cozy exemption$/m]])
    check(`(iv) ${file} records the exemption decision`, heading.test(readFileSync(join(ROOT, file), "utf8")));
}

await browser.close();
if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
