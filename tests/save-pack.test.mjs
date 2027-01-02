// Emberhaven — the camp is kept by the shared Dawn Save, and the starter pack gives what its card prints.
//   node tests/save-pack.test.mjs [--file other.html | --live]
// Fails if broken:
//   (a) a camp saved by the old build (yinghuo-save-v1) is lost or its old key changes;
//   (b) a camp is not the same after a reload, or a damaged save stops the game or resets it without a word;
//   (c) the card shows before the lessons are over, gives something without the tester unlock, gives other numbers
//       than it prints, comes back after a reload, or can be bought twice; the card does not fit 320px.
import path from "node:path";
import { chromium } from "playwright";

const opt = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
const file = path.resolve(opt("--file") || new URL("../index.html", import.meta.url).pathname), url = process.argv.includes("--live") ? "https://emberhaven.dawnstudio.app/" : "http://emberhaven.test/";
const KEY = "emberhaven.save", OLD = "yinghuo-save-v1";
const old = { v: 1, day: 7, phase: 1, phaseT: 3, sound: false, tab: "decor", bag: { berry: 5, mush: 4, fish: 3, herb: 2, wood: 1, stone: 9, jade: 6 }, dishes: { berrytea: 2 }, nodeCd: {}, placed: { chime: true },
  hearts: { tengu: 3 }, chatted: {}, today: { dishes: 1 }, flags: { gathered: 8, cooked: 3, served: 2, crafted: 1, slept: 6 }, tut: 5, tutDone: true, visitor: null, nextVisitIn: 500, totalHearts: 3, log: ["x"] };
let bad = 0;
const check = (name, ok, got) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " — " + JSON.stringify(got)}`); if (!ok) bad++; };
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
const browser = await chromium.launch();
async function open(seed, init) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  await ctx.route(/cloudflareinsights|posthog|fonts\./, (r) => r.abort());
  await ctx.route("http://emberhaven.test/**", (r) => new URL(r.request().url()).pathname === "/" ? r.fulfill({ path: file, contentType: "text/html" }) : r.fulfill({ status: 404 }));
  await ctx.addInitScript((kv) => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const k in kv) localStorage.setItem(k, kv[k]); } }, seed);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(), errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url); await page.waitForFunction(() => window.EMBERHAVEN && document.querySelector("#dgsSheet #dawnPack"));
  return { page, errors, done: () => ctx.close() };
}
const camp = (page) => page.evaluate(() => ({ day: S.day, bag: { ...S.bag }, hearts: S.hearts.tengu, chime: S.placed.chime, tea: S.dishes.berrytea, tut: S.tutDone, sound: S.sound }));
const want = { day: 7, bag: old.bag, hearts: 3, chime: true, tea: 2, tut: true, sound: false };
await Promise.all([
  (async () => {
    const { page, errors, done } = await open({ [OLD]: JSON.stringify(old) });
    same("(a) the old camp moves over", await camp(page), want);
    check("(a) the old key is unchanged", await page.evaluate((k) => localStorage.getItem(k), OLD) === JSON.stringify(old));
    await page.evaluate(() => { S.bag.jade = 11; saveGame(); }); await page.reload(); await page.waitForFunction(() => window.EMBERHAVEN);
    same("(b) a reload keeps the newer camp, not the old one", await camp(page), { ...want, bag: { ...old.bag, jade: 11 } });
    // (c)
    await page.waitForSelector("#dgsSheet #dawnPack button", { state: "attached" }); await page.tap("#dgsGear");
    const card = await page.evaluate(() => { const b = document.querySelector("#dawnPack button"), r = b.getBoundingClientRect(), s = document.getElementById("dgsSheet");
      return { h: r.height, wide: s.scrollWidth <= s.clientWidth, list: [...document.querySelectorAll("#dawnPack li")].map((l) => l.innerText.replace(/\s+/g, "")) }; });
    check("(c) the card fits 320px with a 44px button", card.h >= 44 && card.wide, card);
    same("(c) the card prints the six items", card.list, ["柴×30", "莓×8", "菌×6", "魚×4", "香草×6", "玉色帳篷×1"]);
    const before = await camp(page);
    await page.tap("#dawnPack button");
    same("(c) no unlock: nothing given", await camp(page), before);
    check("(c) no unlock: the card says so", /付款未開通/.test(await page.innerText("#dawnPack [role=status]")));
    await page.evaluate(() => localStorage.setItem("dawn-tester-unlock", "1")); await page.tap("#dawnPack button");
    const bag = { ...before.bag }; for (const [k, n] of [["wood", 30], ["berry", 8], ["mush", 6], ["fish", 4], ["herb", 6]]) bag[k] += n;
    same("(c) unlocked: exactly the printed items", (await camp(page)).bag, bag);
    check("(c) the card is gone, the tent is jade", !(await page.$("#dawnPack button")) && await page.evaluate(() => getComputedStyle(document.querySelector("#tent .lit")).fill === "rgb(79, 169, 138)"));
    await page.reload(); await page.waitForFunction(() => window.EMBERHAVEN); await page.waitForTimeout(1000);
    check("(c) after a reload: still owned, not for sale, items kept", !(await page.$("#dawnPack button")) && await page.evaluate((n) => S.pack && S.bag.wood === n, bag.wood));
    check("no page errors", !errors.length, errors); await done();
  })(),
  (async () => {
    const { page, done } = await open({}); await page.waitForTimeout(1000);
    check("(c) a new player in the lessons sees no pack", !(await page.$("#dawnPack button"))); await done();
  })(),
  (async () => {
    const { page, errors, done } = await open({ [KEY]: "{broken", [KEY + ".bak"]: JSON.stringify({ v: 1, data: { ...old, v: undefined } }) });
    same("(b) a damaged save falls back to the backup", await camp(page), want);
    check("(b) and says so", /備份/.test(await page.innerText("#toast")), await page.innerText("#toast")); check("no page errors", !errors.length, errors); await done();
  })(),
  (async () => {
    const { page, errors, done } = await open({}, () => { for (const k of ["getItem", "setItem"]) Storage.prototype[k] = () => { throw new Error("blocked"); }; });
    check("(b) blocked storage: playable, and said out loud", /儲唔到/.test(await page.innerText("#toast")) && await page.evaluate(() => { document.querySelector('[data-node="wood"]').click(); return S.bag.wood > 2; }));
    await page.evaluate(() => { window.dawnTesterUnlocked = () => true; S.tutDone = true; }); await page.waitForSelector("#dawnPack button", { state: "attached" });
    const n = await page.evaluate(() => { const was = S.bag.wood; document.querySelector("#dawnPack button").click(); return [S.bag.wood - was, S.pack]; });
    same("(c) a pack that cannot be saved is not given", n, [0, false]); check("no page errors", !errors.length, errors); await done();
  })(),
]).catch((e) => check("suite ran", false, String(e.stack || e)));
await browser.close();
console.log(bad ? `save-pack FAIL (${bad})` : "save-pack ok"); process.exit(bad ? 1 : 0);
