// Emberhaven icon law (conv-1771): every camp surface shows a sign + a number, the words live one tap away.
// Fails if broken, in 4 languages at 320x640:
//   (a) a word (any letter left after numbers and units) is visible on a tab, in the scene, the harvest card or a toast;
//       allowed: the open panel's one short title (h2, at most 12 weighted characters)
//   (b) a button or number pill has no accessible name, or a sign is drawn blank
//   (c) the detail sheets do not open from a recipe, a decoration, a spirit, the info button or the hint,
//       do not print the item's name, or do not close with Esc, the X and the backdrop
//   (d) the how-to sheet lost the no-fail promise, the current lesson, the sign legend or the camp log
//   (e) the glyph lib does not load and the game goes blank instead of falling back to words
//   node tests/icon-law.test.mjs [--live]     --file <html> judges another build (e.g. the one before this law)
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const fi = process.argv.indexOf("--file"), FILE = fi > 0 ? resolve(process.argv[fi + 1]) : join(ROOT, "index.html");
let passed = 0, failed = 0;
const check = (name, ok, detail = "") => { ok ? passed++ : failed++; console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : " — " + detail}`); };

let base = "https://emberhaven.dawnstudio.app/", server;
if (!LIVE) {
  server = createServer((q, s) => {
    const p = q.url.split("?")[0], f = p === "/" ? FILE : join(ROOT, p);
    if (!existsSync(f)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { "content-type": extname(f) === ".html" ? "text/html" : "application/octet-stream" }); s.end(readFileSync(f));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}/`;
}
const browser = await chromium.launch();
const GLYPH = /\/lib\/dawn-glyph\//;

async function open(lang, noLib) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript((l) => { if (!localStorage.getItem("yinghuo-lang")) localStorage.setItem("yinghuo-lang", l); }, lang);
  if (noLib) await ctx.route(GLYPH, (r) => r.fulfill({ status: 404, body: "" }));
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.EMBERHAVEN && document.getElementById("dgsGear"), null, { timeout: 15000 });
  return { ctx, page, errors };
}

// visible words, nameless controls and blank signs on the page (settings sheet and closed dialogs are not displayed)
const scan = (page) => page.evaluate(() => {
  const shown = (e) => { for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === "none" || s.visibility === "hidden") return false; } const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  const letters = (t) => t.replace(/\d+\s*s\b/g, "").replace(/[^\p{L}]/gu, "");
  const wide = (t) => [...t].reduce((n, c) => n + (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(c) ? 2 : 1), 0);
  const words = [], nameless = [], blank = []; let titles = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const e = n.parentElement, t = n.textContent.trim();
    if (!letters(t) || /^(SCRIPT|STYLE)$/.test(e.tagName) || !shown(e)) continue;
    if (e.closest(".panel h2") && ++titles === 1 && wide(t) <= 12) continue;
    words.push(`${e.id || e.className || e.tagName}「${t.slice(0, 20)}」`);
  }
  for (const e of document.querySelectorAll("button, .pill")) if (shown(e) && !(e.getAttribute("aria-label") || "").trim() && !letters(e.textContent) && !e.closest(".recipe .pill")) nameless.push(e.id || e.className);
  for (const u of document.querySelectorAll("svg.dg use")) if (!document.querySelector(u.getAttribute("href"))) blank.push(u.getAttribute("href"));
  return { words: [...new Set(words)], nameless, blank, signs: document.querySelectorAll("svg.dg").length };
});
async function surface(page, name) {
  const r = await scan(page);
  check(`${name}: no words`, r.words.length === 0, r.words.join(" "));
  check(`${name}: controls and pills are named, signs are drawn`, !r.nameless.length && !r.blank.length && r.signs > 10, JSON.stringify(r));
}

async function suite(lang) {
  console.log(`\n[${lang}]`);
  const { ctx, page, errors } = await open(lang);
  await surface(page, `${lang} first screen`);
  // a full camp: goods, dishes, one decoration, a guest who wants a dish we have
  await page.evaluate(() => {
    const S = window.EMBERHAVEN.state();
    S.bag = { berry: 12, mush: 3, fish: 4, herb: 5, wood: 8, stone: 3, jade: 2 }; S.dishes = { berrytea: 1, grillfish: 1, mushsoup: 1, berryplate: 1, feast: 1 };
    S.placed = { chime: true }; S.hearts.kappa = 3; arrive();
    S.visitor.x = 26; S.visitor.y = 67; renderAll(); // the guest's closest spot to the berry bush: the bush must stay tappable
  });
  for (const tab of ["cook", "visitor", "decor", "roster"]) { await page.click(`#tab-${tab}`); await surface(page, `${lang} ${tab}`); }
  const hints = await page.evaluate(() => { // every tutorial step, then every state after it
    const S = window.EMBERHAVEN.state(), v = S.visitor, out = [], h = () => { renderHint(); const e = document.getElementById("hint"); out.push([e.textContent, e.querySelectorAll("svg.dg").length, e.getAttribute("aria-label")]); };
    for (let i = 0; i < 5; i++) { S.tut = i; h(); }
    S.tut = 2; S.visitor = null; h(); S.tutDone = true; S.tut = 5; h(); S.visitor = v; h(); const d = S.dishes; S.dishes = {}; h(); const b = S.bag; S.bag = {}; h();
    S.dishes = d; S.bag = b; renderAll(); return out;
  });
  check(`${lang} hint: all 10 states are signs with a sentence as name`, hints.length === 10 && hints.every(([t, n, a]) => !/\p{L}/u.test(t) && n > 0 && a.length > 5 && !/[<{]/.test(a)), JSON.stringify(hints));

  // (c) detail sheets
  const box = (sel) => page.evaluate((s) => { const d = document.querySelector("dialog[open]"); return { id: d && d.id, text: d ? d.innerText : "", clipped: d ? d.scrollWidth > d.clientWidth + 1 : false, sel: s }; }, sel);
  const closed = async (how) => check(`${lang} sheet closes with ${how}`, await page.evaluate(() => !document.querySelector("dialog[open]")));
  for (const [tab, sel, table] of [["cook", "[data-recipe=feast]", "RECIPES"], ["decor", "[data-decor=lantern]", "DECORS"], ["roster", ".mate[data-spirit=kappa]", "SPIRITS"]]) {
    await page.click(`#tab-${tab}`); await page.click(sel);
    const d = await box(sel), id = /=(\w+)/.exec(sel)[1];
    const item = await page.evaluate(([t, i, l]) => { const o = window[t].find((x) => x.id === i); return [o[l], o.line[l]]; }, [table, id, lang]);
    check(`${lang} ${sel} opens its detail with name and text`, d.id === "detail" && item.every((x) => d.text.includes(x)) && !d.clipped, JSON.stringify([d, item]));
    if (tab === "cook") { await page.keyboard.press("Escape"); await closed("Esc"); }
    else if (tab === "decor") { await page.click("#detail [data-close]"); await closed("the X"); }
    else { await page.mouse.click(160, 8); await closed("the backdrop"); }
  }
  for (const sel of ["#btn-info", "#hint"]) {
    await page.click(sel); const d = await box(sel);
    const want = await page.evaluate(() => [t("cook_note"), t("cook_sub"), t("decor_sub"), t("roster_sub"), plain(hintNow().text), ...Object.keys(ING).map((k) => ING[k][S.lang]), ...RECIPES.map(nm), ...PHASES.map(nm)]);
    const has = d.text.replace(/\s+/g, "");
    check(`${lang} ${sel}: rules, lesson, legend and log`, d.id === "info" && want.every((x) => has.includes(x.replace(/\s+/g, ""))) && (await page.locator("#log li").count()) > 0 && !d.clipped, JSON.stringify(want.filter((x) => !has.includes(x.replace(/\s+/g, "")))));
    await page.click("#info [data-close]");
  }

  // play it: gather, cook, build, serve (thank-you card), sleep (harvest card)
  await page.click("[data-node=berry]", { timeout: 5000 }); await surface(page, `${lang} gather`);
  await page.click("#tab-cook"); await page.click("[data-cook=berrytea]"); await page.waitForTimeout(950); await surface(page, `${lang} cooked`);
  await page.click("#tab-decor"); await page.click("[data-craft=lantern]"); await page.waitForTimeout(350); await surface(page, `${lang} built + toast`);
  await page.click("#tab-visitor"); await page.click("#btn-serve"); await page.waitForTimeout(1750);
  check(`${lang} thank-you card is up`, await page.locator("#ceremony").isVisible()); await surface(page, `${lang} thank-you card`);
  await page.waitForFunction(() => document.getElementById("ceremony").hidden, null, { timeout: 6000 });
  await page.evaluate(() => { window.EMBERHAVEN.state().today.fiveId = "kappa"; });
  await page.click("#btn-sleep"); await page.waitForTimeout(350);
  check(`${lang} harvest card is up`, await page.locator("#ceremony").isVisible()); await surface(page, `${lang} harvest card + toast`);
  await page.click("#tab-visitor"); await surface(page, `${lang} no guest`);
  check(`${lang} no page errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function noLib() {
  const { ctx, page, errors } = await open("zh", true);
  const r = await page.evaluate(() => ({ cook: document.querySelector("[data-cook]").textContent, tab: document.getElementById("tab-roster").textContent, node: document.querySelector("[data-node=berry]").textContent }));
  console.log("\n[glyph lib down]");
  check("words stand in for the signs, no page error", /煮/.test(r.cook) && r.tab === "名冊" && /莓/.test(r.node) && !errors.length, JSON.stringify([r, errors]));
  await ctx.close();
}

try { await Promise.all([suite("zh"), suite("en"), suite("ja"), suite("ko"), noLib()]); }
catch (e) { failed++; console.log("  FAIL the run stopped: " + (e.stack || e)); }
await browser.close(); if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
