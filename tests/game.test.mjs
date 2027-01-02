// Emberhaven rules test: what the player owns and earns. Gather, cook, build, guests, the day clock, the
// tutorial, the save and the tester code, played in the real page with a paused clock and a fixed Math.random.
// Also what tells the player so: numbers, hint, lesson pulse, sheets, texts in four languages, sound, and
// whether everything in the scene can be touched; and a long play that must never break the camp's own sums.
//
//   node tests/game.test.mjs                  this repo's index.html
//   node tests/game.test.mjs --file <html>    another build
//
// known() pins a bug this suite found that is still in the game: it prints BUG and does not fail the run.
// Once the bug is fixed known() fails and asks to become a plain check().
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const fi = process.argv.indexOf("--file"), FILE = fi > 0 ? resolve(process.argv[fi + 1]) : join(ROOT, "index.html");
const HTML = readFileSync(FILE, "utf8");
const URL_ = "http://emberhaven.test/";
const LOCK_URL = "https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js";
const LOCK_JS = await (await fetch(LOCK_URL, { cache: "no-store" })).text();
const SAVE = "yinghuo-save-v1";

let passed = 0, failed = 0, bugs = 0;
const check = (name, ok, detail) => { ok ? passed++ : failed++; console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${ok || detail === undefined ? "" : " — " + JSON.stringify(detail)}`); };
const known = (name, ok, detail) => {
  if (ok) { failed++; console.log(`  FAIL ${name} — this known bug is fixed: turn known() into check()`); }
  else { bugs++; console.log(`  BUG  ${name} — ${JSON.stringify(detail)}`); }
};
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });

const browser = await chromium.launch();

// A camp of its own per case. save: raw text put in localStorage before the first boot.
// libs: load the real glyph and settings libs. init: script run in the page before the game's own.
async function camp({ save, storageBlocked, libs, lock = true, init, width = 390, height = 844 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", (r) => {
    const u = r.request().url();
    if (u === URL_) return r.fulfill({ contentType: "text/html", body: HTML });
    if (u === LOCK_URL && lock) return r.fulfill({ contentType: "text/javascript", body: LOCK_JS });
    if (libs && u.startsWith("https://dawnstudio.app/lib/")) return r.continue();
    return r.abort(); // the rules must hold without the glyph and settings libs
  });
  await page.addInitScript(({ save, storageBlocked, SAVE }) => {
    window.__rnd = 0; Math.random = () => window.__rnd;
    if (storageBlocked) Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    else if (save !== undefined && !sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem(SAVE, save); }
  }, { save, storageBlocked, SAVE });
  if (init) await page.addInitScript(init);
  await page.clock.install({ time: new Date("2026-01-01T08:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T09:00:00Z"));
  await page.goto(URL_, { waitUntil: "load" });
  const g = {
    page, errors,
    run: (ms) => page.clock.runFor(ms),
    S: () => page.evaluate(() => JSON.parse(JSON.stringify(EMBERHAVEN.state()))),
    set: (patch) => page.evaluate((p) => { Object.assign(EMBERHAVEN.state(), p); renderAll(); }, patch),
    tap: (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return "missing"; if (el.disabled) return "disabled"; el.click(); return "ok"; }, sel),
    saved: () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE),
    guest: (id, want) => g.set({ visitor: { id, want, served: false, x: 29, y: 65 }, tab: "visitor" }),
    done: async (label) => { check(`${label}: no page errors`, errors.length === 0, errors); await ctx.close(); },
  };
  return g;
}
const EMPTY = { berry: 0, mush: 0, fish: 0, herb: 0, wood: 0, stone: 0, jade: 0 };
const QUIET = { tut: 5, tutDone: true, visitor: null, nextVisitIn: 99999 };

console.log("\n[gather]");
{
  const g = await camp();
  const nodes = await g.page.evaluate(() => NODES.map(({ id, ing, n, cd }) => ({ id, ing, n, cd })));
  for (const n of nodes) {
    await g.set({ ...QUIET, bag: { ...EMPTY } });
    await g.tap(`[data-node="${n.id}"]`);
    const a = await g.S();
    await g.page.evaluate((id) => gather(id), n.id);
    const b = await g.S();
    check(`${n.id}: +${n.n} once, then rests ${n.cd}s`, a.bag[n.ing] === n.n && a.nodeCd[n.id] === n.cd && b.bag[n.ing] === n.n, { a: a.bag, b: b.bag });
  }
  await g.set({ nodeCd: Object.fromEntries(nodes.map((n) => [n.id, 0])), bag: { ...EMPTY } });
  await g.tap('[data-node="wood"]');
  const cd = nodes.find((n) => n.id === "wood").cd;
  await g.run((cd - 1) * 1000);
  await g.page.evaluate(() => gather("wood"));
  const early = (await g.S()).bag.wood;
  await g.run(1000);
  await g.tap('[data-node="wood"]');
  eq("a spot gives again only when its rest is over", [early, (await g.S()).bag.wood], [2, 4]);
  await g.done("gather");
}

console.log("\n[cook]");
{
  const g = await camp();
  const recipes = await g.page.evaluate(() => RECIPES.map(({ id, needs }) => ({ id, needs })));
  for (const r of recipes) {
    await g.set({ ...QUIET, tab: "cook", bag: { ...EMPTY, ...r.needs }, dishes: {} });
    await g.tap(`[data-cook="${r.id}"]`);
    const again = await g.tap(`[data-cook="${r.id}"]`);
    const mid = await g.S();
    await g.run(900);
    const end = await g.S();
    check(`${r.id}: uses the printed needs, one dish after 0.9s, second tap does nothing`,
      again === "disabled" && !mid.dishes[r.id] && end.dishes[r.id] === 1 && Object.values(end.bag).every((v) => v === 0), { again, mid: mid.dishes, end });
    const k = Object.keys(r.needs)[0];
    await g.set({ bag: { ...EMPTY, ...r.needs, [k]: r.needs[k] - 1 }, dishes: {} });
    const short = await g.tap(`[data-cook="${r.id}"]`);
    const before = (await g.S()).bag;
    await g.page.evaluate((id) => cook(id, document.createElement("button")), r.id);
    await g.run(900);
    const s = await g.S();
    check(`${r.id}: one ${k} short: button off, nothing taken`, short === "disabled" && !s.dishes[r.id] && JSON.stringify(s.bag) === JSON.stringify(before), s);
  }
  await g.done("cook");
}

console.log("\n[build]");
{
  const g = await camp();
  const decors = await g.page.evaluate(() => DECORS.map(({ id, cost, warm }) => ({ id, cost, warm })));
  let warm = 0;
  for (const d of decors) {
    await g.set({ ...QUIET, tab: "decor", bag: { ...EMPTY, ...d.cost } });
    await g.tap(`[data-craft="${d.id}"]`);
    warm += d.warm;
    const a = await g.S(), w = await g.page.evaluate(() => warmth());
    await g.set({ bag: { ...EMPTY, ...d.cost } });
    const btn = await g.tap(`[data-craft="${d.id}"]`);
    await g.page.evaluate((id) => craft(id), d.id);
    const b = await g.S();
    check(`${d.id}: pays the printed cost, warmth ${w}, cannot be bought twice`,
      a.placed[d.id] === true && Object.values(a.bag).every((v) => v === 0) && w === warm && btn === "missing"
      && Object.entries(d.cost).every(([k, v]) => b.bag[k] === v), { a: a.bag, b: b.bag, w, btn });
  }
  await g.done("build");
}

console.log("\n[guests]");
{
  const g = await camp();
  await g.set({ ...QUIET, dishes: { berryplate: 1 }, bag: { ...EMPTY } });
  await g.guest("kappa", "berryplate");
  eq("serve button is there when the dish is ready", await g.tap("#btn-serve"), "ok");
  let s = await g.S();
  eq("serving takes the dish and gives 2 hearts at once", [s.dishes.berryplate, s.hearts.kappa, s.totalHearts, s.flags.served], [0, 2, 2, 1]);
  await g.run(1600);
  s = await g.S();
  eq("then 1 jade, the guest goes, the next comes in 20s", [s.bag.jade, s.visitor, s.nextVisitIn > 18 && s.nextVisitIn <= 20], [1, null, true]);

  await g.set({ placed: { lantern: true, chime: true }, dishes: { berryplate: 1 }, bag: { ...EMPTY }, hearts: { ...s.hearts, kappa: 0 } });
  await g.guest("kappa", "berryplate");
  await g.tap("#btn-serve");
  eq("warmth 3 gives a third heart", (await g.S()).hearts.kappa, 3);
  await g.run(1600);

  await g.set({ dishes: { berryplate: 1 }, bag: { ...EMPTY }, hearts: { ...s.hearts, kappa: 4 }, totalHearts: 4, today: { dishes: 0, served: 0, hearts: 0, jade: 0, fiveId: null } });
  await g.guest("kappa", "berryplate");
  await g.page.evaluate(() => { window.__rnd = 0.99; });
  await g.tap("#btn-serve");
  await g.run(1600);
  s = await g.S();
  eq("hearts stop at 5 and only the real gain is counted; an old friend leaves 3 jade", [s.hearts.kappa, s.totalHearts, s.today.hearts, s.today.fiveId, s.bag.jade], [5, 5, 1, "kappa", 3]);

  await g.set({ dishes: {}, hearts: { ...s.hearts, oni: 0 }, chatted: {} });
  await g.guest("oni", "mushsoup");
  const noServe = await g.tap("#btn-serve");
  await g.page.evaluate(() => serve());
  s = await g.S();
  eq("no dish: no serve button, no hearts, the guest stays", [noServe, s.hearts.oni, s.visitor.id], ["missing", 0, "oni"]);
  await g.tap("#btn-chat");
  eq("the first chat gives 1 heart, then the button is gone", [(await g.S()).hearts.oni, await g.tap("#btn-chat")], [1, "missing"]);

  const picks = await g.page.evaluate(() => {
    const S = EMBERHAVEN.state(), bad = [];
    S.placed = {};
    for (S.phase = 0; S.phase < 4; S.phase++) for (const r of [0, 0.5, 0.99]) { window.__rnd = r; const p = pickVisitor(); if (!p.phases.includes(S.phase)) bad.push([S.phase, p.id]); }
    const drawn = DECORS.map((d) => { S.placed = { [d.id]: true }; const sp = spirit(d.spirit); S.phase = sp.phases[0]; window.__rnd = 0.99; return pickVisitor().id === d.spirit; });
    window.__rnd = 0; S.placed = {}; S.phase = 0; arrive(); const fav = S.visitor.want === spirit(S.visitor.id).fav;
    return { bad, drawn, fav, favs: SPIRITS.every((s) => !!recipe(s.fav)) };
  });
  check("guests come only in their own part of the day", picks.bad.length === 0, picks.bad);
  check("each decoration draws its spirit", picks.drawn.every(Boolean), picks.drawn);
  check("every favourite is a real recipe, and a guest can ask for it", picks.favs && picks.fav, picks);
  await g.done("guests");
}

console.log("\n[day clock]");
{
  const g = await camp();
  const LEN = await g.page.evaluate(() => PHASE_LEN);
  await g.set({ ...QUIET, phase: 0, phaseT: 0, day: 1 });
  await g.run((LEN - 1) * 1000);
  const a = await g.S();
  await g.run(1000);
  const b = await g.S();
  eq(`a part of the day lasts ${LEN}s`, [a.phase, b.phase], [0, 1]);
  await g.set({ dishes: { feast: 2 }, today: { dishes: 2, served: 0, hearts: 0, jade: 0, fiveId: null } });
  await g.guest("kappa", "berryplate");
  await g.run(LEN * 3 * 1000);
  const c = await g.S();
  eq("four parts make a day; today's count restarts", [c.day, c.phase, c.today.dishes], [2, 0, 0]);
  eq("a guest nobody served leaves without cost", [c.visitor, c.hearts.kappa, c.dishes.feast], [null, 0, 2]);
  await g.set({ visitor: null, nextVisitIn: 3 });
  await g.run(2000);
  const early = (await g.S()).visitor;
  await g.run(1000);
  check("the next guest arrives when the wait is over", early === null && !!(await g.S()).visitor);

  await g.set({ phase: 2, phaseT: 40 });
  await g.tap("#btn-sleep");
  const d = await g.S();
  eq("Sleep: next morning, no guest, one is due in 8s", [d.day, d.phase, d.phaseT, d.visitor, d.nextVisitIn], [3, 0, 0, null, 8]);
  await g.done("day clock");
}

console.log("\n[tutorial]");
{
  const g = await camp();
  const step = async () => { const s = await g.S(); return [s.tut, s.tutDone]; };
  const seen = [await step()];
  await g.tap('[data-node="berry"]'); seen.push(await step());
  await g.tap("[data-cook]:not(:disabled)"); await g.run(900); seen.push(await step());
  await g.set({ dishes: { berryplate: 1 } }); await g.guest("kappa", "berryplate");
  await g.tap("#btn-serve"); await g.run(1600); seen.push(await step());
  await g.set({ bag: { ...EMPTY, wood: 3 } }); await g.tap('[data-craft="chime"]'); seen.push(await step());
  await g.tap("#btn-sleep"); seen.push(await step());
  eq("gather, cook, serve, build, sleep: one lesson each, then done", seen, [[0, false], [1, false], [2, false], [3, false], [4, false], [5, true]]);
  await g.done("tutorial");
}

console.log("\n[save]");
{
  const KEYS = ["day", "phase", "phaseT", "sound", "tab", "bag", "dishes", "nodeCd", "placed", "hearts", "chatted", "today", "flags", "tut", "tutDone", "visitor", "nextVisitIn", "totalHearts", "log"];
  const pick = (s) => Object.fromEntries(KEYS.map((k) => [k, s[k]]));
  const g = await camp();
  eq("a first visit starts on day 1 and is saved", [(await g.S()).day, (await g.saved()).v], [1, 1]);
  await g.tap('[data-lang="ja"]');
  await g.set({
    day: 12, phase: 2, phaseT: 30, sound: false, tab: "decor", bag: { berry: 7, mush: 6, fish: 5, herb: 4, wood: 3, stone: 2, jade: 9 }, dishes: { feast: 2 },
    nodeCd: { berry: 3, mush: 0, herb: 0, fish: 9, wood: 0, stone: 1 }, placed: { lantern: true }, hearts: { kappa: 5, bakeneko: 1, tamamo: 0, tengu: 2, oni: 3 }, chatted: { kappa: true },
    today: { dishes: 1, served: 2, hearts: 3, jade: 4, fiveId: "kappa" }, flags: { gathered: 9, cooked: 8, served: 7, crafted: 6, slept: 5 }, tut: 5, tutDone: true,
    visitor: { id: "oni", want: "mushsoup", served: false, x: 28, y: 64 }, nextVisitIn: 11, totalHearts: 11, log: ["<b>a</b>", "b"],
  });
  const before = await g.S();
  await g.page.reload({ waitUntil: "load" });
  const after = await g.S();
  const lost = KEYS.filter((k) => JSON.stringify(pick(before)[k]) !== JSON.stringify(pick(after)[k]));
  check("a reload brings back every saved field", lost.length === 0, lost.map((k) => [k, before[k], after[k]]));
  eq("and the language", after.lang, "ja");
  await g.done("save");

  for (const [name, save] of [["not JSON", "{oops"], ["null", "null"], ["another version", '{"v":2,"day":50}']]) {
    const c = await camp({ save });
    const s = await c.S();
    check(`save is ${name}: a fresh camp`, s.day === 1 && s.bag.berry === 2 && !s.tutDone, s);
    await c.done(`save is ${name}`);
  }
  const c = await camp({ save: JSON.stringify({ v: 1, day: 4, phase: 9, phaseT: 9999, tab: "shop", bag: { berry: -5, wood: "x", jade: 3, gold: 9 }, dishes: { feast: 1, pizza: 4 }, hearts: { kappa: 99, oni: 4 }, placed: { lantern: "yes", chime: true }, visitor: { id: "dragon", want: "feast" }, today: { fiveId: "dragon" }, log: ["a", 7, "b", "c", "d", "e", "f"], tut: 77 }) });
  const s = await c.S();
  eq("a damaged save: good values kept", [s.day, s.bag.jade, s.dishes.feast, s.hearts.oni, s.placed.chime], [4, 3, 1, 4, true]);
  eq("bad values replaced by the defaults", [s.phase, s.phaseT, s.tab, s.bag.berry, s.bag.wood, s.bag.gold ?? null, s.dishes.pizza ?? null, s.hearts.kappa, s.placed.lantern ?? null, s.visitor, s.today.fiveId, s.log, s.tut],
    [0, 0, "cook", 2, 2, null, null, 0, null, null, null, ["a", "b", "c", "d", "e"], 0]);
  await c.done("damaged save");

  const b = await camp({ storageBlocked: true });
  await b.tap('[data-node="berry"]');
  eq("storage blocked: the camp still plays", (await b.S()).bag.berry, 4);
  await b.done("storage blocked");
}

console.log("\n[tester code]");
{
  const g = await camp();
  const enter = (code) => g.page.evaluate((c) => { document.getElementById("dawnRedeemInput").value = c; document.getElementById("dawnRedeemBtn").click(); return [dawnTesterUnlocked(), document.getElementById("dawnRedeemMsg").className]; }, code);
  eq("a wrong code unlocks nothing", await enter("DAWN22"), [false, "dr-msg bad"]);
  eq("the code works in lower case with spaces", await enter(" dawn222 "), [true, "dr-msg ok"]);
  await g.page.reload({ waitUntil: "load" });
  eq("it survives a reload and can be cleared", await g.page.evaluate(() => { const on = dawnTesterUnlocked(); document.getElementById("dawnRedeemClear").click(); return [on, dawnTesterUnlocked()]; }), [true, false]);
  await g.done("tester code");
}

console.log("\n[numbers on screen]");
{
  const g = await camp();
  const shown = () => g.page.evaluate(() => {
    const el = (id) => document.getElementById(id), n = (e) => +(e.textContent.match(/\d+/) || [])[0], named = (e) => +(e.getAttribute("aria-label").match(/\d+/) || [])[0];
    return { jade: [n(el("st-jade")), named(el("st-jade"))], hearts: [n(el("st-hearts")), named(el("st-hearts"))], day: [n(el("st-day")), named(el("st-day"))], warm: [n(el("warm-pill")), named(el("warm-pill"))],
      bag: [...document.querySelectorAll("#bag .pill")].map((e) => [e.getAttribute("aria-label"), n(e)]), bar: Math.round(parseFloat(el("dayfill").style.width)) };
  });
  await g.set({ ...QUIET, day: 7, phase: 1, phaseT: 0, totalHearts: 13, placed: { lantern: true, chime: true }, bag: { berry: 1, mush: 2, fish: 3, herb: 4, wood: 5, stone: 6, jade: 8 }, dishes: { feast: 9 } });
  await g.page.evaluate(() => { EMBERHAVEN.state().bag.jade = 11; renderAll(); }); // a second gain while the first one still counts up
  await g.run(1100);
  const a = await shown();
  eq("day, jade, hearts and warmth: the printed number and the spoken one are the camp's", [a.day, a.jade, a.hearts, a.warm], [[7, 7], [11, 11], [13, 13], [3, 3]]);
  eq("the bag strip lists each good and each dish with its count", a.bag.map((x) => x[1]), [1, 2, 3, 4, 5, 6, 9]);
  check("the bag strip names what it counts", ["莓 1", "菌 2", "魚 3", "香草 4", "柴 5", "石 6"].every((x, i) => a.bag[i][0] === x) && /×9$/.test(a.bag[6][0]), a.bag);
  check("the day bar follows the clock", a.bar >= 25 && a.bar <= 28, a.bar);
  await g.done("numbers");
}

console.log("\n[hint]");
{
  const g = await camp();
  const bad = await g.page.evaluate((EMPTY) => {
    const S = EMBERHAVEN.state(), out = []; S.tutDone = true; S.tut = 5;
    const words = () => { renderHint(); const e = document.getElementById("hint"); return [e.textContent, e.getAttribute("aria-label")]; };
    const flat = (k, r) => plain(t(k).replace("{n}", nm(spirit("oni"))).replace("{r}", nm(r)));
    for (S.lang of LANGS) for (const r of RECIPES) {
      S.visitor = { id: "oni", want: r.id, served: false, x: 29, y: 65 };
      S.bag = { ...EMPTY }; S.dishes = { [r.id]: 1 };
      let [sign, name] = words(); if (name !== flat("hint_serve", r) || !sign.includes(t("serve"))) out.push([S.lang, r.id, "serve", sign, name]);
      S.dishes = {}; S.bag = { ...EMPTY, ...r.needs };
      [sign, name] = words(); if (name !== flat("hint_cancook", r) || !sign.includes(t("cook_btn"))) out.push([S.lang, r.id, "cook", sign, name]);
      for (const k in r.needs) { // one good short: that good, and no other, is the one to look for
        S.bag = { ...EMPTY, ...r.needs, [k]: r.needs[k] - 1 }; [sign, name] = words();
        if (name !== flat("hint_gather", r) || sign !== ING[k][S.lang]) out.push([S.lang, r.id, "gather " + k, sign, name]);
      }
    }
    return out;
  }, EMPTY);
  check("for every dish, in four languages: serve it, cook it, or find exactly what is missing", bad.length === 0, bad.slice(0, 3));
  await g.done("hint");
}

console.log("\n[lesson pulse]");
{
  const g = await camp();
  const pulses = () => g.page.evaluate(() => [...document.querySelectorAll(".teach")].map((e) => e.id || Object.entries(e.dataset).map((x) => x.join("=")).join()));
  const want = { id: "kappa", want: "berryplate", served: false, x: 29, y: 65 };
  // each case on a page of its own state: the pulse left over from an earlier one is judged under [known bugs]
  const cases = [
    ["1 gather", { tut: 0 }, "node=berry"],
    ["2 cook, other tab", { tut: 1, tab: "roster" }, "tab-cook"], ["2 cook", { tut: 1, tab: "cook" }, "cook=berrytea"],
    ["3 serve, other tab", { tut: 2, tab: "cook", visitor: want, dishes: { berryplate: 1 } }, "tab-visitor"], ["3 serve", { tut: 2, tab: "visitor", visitor: want, dishes: { berryplate: 1 } }, "btn-serve"],
    ["3 cook the wish", { tut: 2, tab: "cook", visitor: want, bag: { ...EMPTY, berry: 3 } }, "cook=berryplate"], ["3 find the missing good", { tut: 2, visitor: want, bag: { ...EMPTY, wood: 9 } }, "node=berry"],
    ["4 build, other tab", { tut: 3, tab: "cook" }, "tab-decor"], ["4 build", { tut: 3, tab: "decor", bag: { ...EMPTY, wood: 3 } }, "craft=chime"],
    ["5 sleep", { tut: 4 }, "btn-sleep"], ["finished", { tut: 5, tutDone: true }, undefined],
  ];
  for (const [name, patch, target] of cases) {
    await g.page.evaluate(() => document.querySelectorAll(".teach").forEach((e) => e.classList.remove("teach")));
    await g.set({ tutDone: false, visitor: null, nextVisitIn: 99999, dishes: {}, bag: { ...EMPTY, berry: 2, herb: 1 }, ...patch });
    eq(`lesson ${name}: only the next control pulses`, await pulses(), target ? [target] : []);
  }
  await g.done("lesson pulse");
}

console.log("\n[detail sheets]");
{
  const g = await camp();
  await g.set({ ...QUIET, placed: { lantern: true }, bag: { ...EMPTY, berry: 1, herb: 6, wood: 2 }, hearts: { kappa: 5, bakeneko: 2, tamamo: 0, tengu: 0, oni: 0 } });
  await g.guest("bakeneko", "feast");
  const open = (sel) => g.page.evaluate((s) => { document.querySelector(s).click(); const d = document.getElementById("detail"), out = { text: d.innerText.replace(/\s+/g, ""), needs: [...d.querySelectorAll(".need")].map((e) => [e.textContent.match(/\d+\/\d+/)[0], e.classList.contains("ok")]) }; d.close(); return out; }, sel);
  eq("a recipe: have and need of each good, short ones marked", (await open("[data-recipe=berrytea]")).needs, [["1/2", false], ["6/1", true]]);
  eq("a decoration not built yet: its cost", (await open("[data-decor=chime]")).needs, [["2/3", false]]);
  const built = await open("[data-decor=lantern]");
  check("a built decoration: no cost, says it is placed", built.needs.length === 0 && built.text.includes("暖意+2") && built.text.includes(await g.page.evaluate(() => t("placed"))), built);
  const [guest, friend] = [await open("#roster [data-spirit=bakeneko]"), await open("#roster [data-spirit=kappa]")];
  const say = await g.page.evaluate(() => ({ want: t("want") + nm(recipe("feast")), here: t("visiting"), away: t("away"), old: t("maxheart") }));
  const sq = (x) => x.replace(/\s+/g, "");
  check("a guest: hearts, and what they want now", guest.text.includes("2/5") && guest.text.includes(sq(say.here)) && guest.text.includes(sq(await g.page.evaluate(() => nm(recipe("feast"))))), guest);
  check("an old friend who is away", friend.text.includes(sq(say.old)) && friend.text.includes(sq(say.away)), friend);
  await g.done("detail sheets");
}

console.log("\n[four languages]");
{
  const g = await camp();
  const bad = await g.page.evaluate(() => {
    const out = [], holes = (x) => (String(x).match(/\{\w\}/g) || []).sort().join();
    for (const [name, table] of [["L", L], ["CER", CER], ["TUTL", TUTL], ["LOCK_L", LOCK_L]])
      for (const l of LANGS) for (const k of new Set(LANGS.flatMap((x) => Object.keys(table[x])))) {
        const v = table[l][k]; if (typeof v !== "string" || !v.trim() || holes(v) !== holes(table.zh[k])) out.push([name, l, k, v]);
      }
    const things = { NODES, RECIPES, DECORS, SPIRITS, PHASES, ING: Object.values(ING) };
    for (const name in things) for (const o of things[name]) for (const [part, x] of [["name", o], ["line", o.line], ["fx", o.fx], ["act", o.act]])
      if (x) for (const l of LANGS) if (typeof x[l] !== "string" || !x[l].trim()) out.push([name, o.id || o.en, part, l]);
    return out;
  });
  check("every text exists in every language, with the same {blanks}", bad.length === 0, bad.slice(0, 5));
  const first = await g.page.evaluate(() => [...document.querySelectorAll("[data-lang]")].map((b) => { b.click(); return [b.dataset.lang, document.documentElement.lang, document.getElementById("cook-h").textContent === L[b.dataset.lang].tab_cook, localStorage.getItem("yinghuo-lang")]; }));
  eq("each language button changes the page, its lang mark and the remembered choice", first, [["zh", "zh-Hant", true, "zh"], ["en", "en", true, "en"], ["ja", "ja", true, "ja"], ["ko", "ko", true, "ko"]]);
  await g.done("four languages");
  const odd = await camp({ init: () => localStorage.setItem("yinghuo-lang", "tlh") });
  eq("an unknown remembered language falls back to Chinese", (await odd.S()).lang, "zh");
  await odd.done("unknown language");
}

console.log("\n[sound]");
{
  const init = () => {
    window.__tones = 0; const p = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
    window.AudioContext = function () { return { currentTime: 0, state: "running", createOscillator: () => ({ frequency: {}, connect() {}, start() { window.__tones++; }, stop() {} }), createGain: () => ({ gain: p, connect() {} }) }; };
  };
  const g = await camp({ init });
  const tones = () => g.page.evaluate(() => { const n = window.__tones; window.__tones = 0; return n; });
  await tones(); await g.tap('[data-node="berry"]');
  check("sound on: gathering is heard", (await tones()) > 0);
  await g.tap("#btn-sound");
  await tones(); await g.tap('[data-node="wood"]'); await g.tap("#btn-sleep");
  eq("sound off: silence", await tones(), 0);
  await g.page.reload({ waitUntil: "load" }); await tones(); await g.tap('[data-node="herb"]');
  eq("still off after a reload, and the button says so", [await tones(), await g.page.evaluate(() => document.getElementById("btn-sound").textContent === t("sound_off"))], [0, true]);
  await g.done("sound");
  const mute = await camp({ init: () => { window.AudioContext = window.webkitAudioContext = function () { throw new Error("no audio"); }; } });
  await mute.tap('[data-node="berry"]');
  eq("a device without audio still plays", (await mute.S()).bag.berry, 4);
  await mute.done("no audio");
}

console.log("\n[shared libs down]");
{
  const g = await camp(); // the settings lib is not served here
  const open = await g.page.evaluate(() => ["[data-lang=en]", "#btn-sound", "#dawnRedeemInput"].map((s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return !!e.checkVisibility() && r.width > 2 && r.height > 2; }));
  eq("settings lib down: language, sound and code stay on the page", open, [true, true, true]);
  await g.done("settings lib down");
  const l = await camp({ lock: false });
  await l.tap('[data-node="berry"]');
  eq("lock lib down: the camp still plays", (await l.S()).bag.berry, 4);
  const back = l.page.waitForEvent("load", { timeout: 5000 }).then(() => true, () => false);
  await l.tap("#btn-lock");
  check("lock lib down: a tap on the red ! loads the page again", await back);
  await l.done("lock lib down");
}

console.log("\n[touch]");
for (const [width, height] of [[320, 640], [390, 844]]) {
  const g = await camp({ libs: true, width, height });
  await g.set({ ...QUIET, placed: { lantern: true, chime: true, flower: true, jadeperch: true } });
  const covered = await g.page.evaluate(() => {
    const S = EMBERHAVEN.state(), out = [];
    for (const [x, y] of [[26, 63], [26, 67], [32, 63], [32, 67]]) { // the corners of where a guest can sit
      S.visitor = { id: "kappa", want: "feast", served: false, x, y }; renderAll();
      for (const e of document.querySelectorAll("#hotlayer .hotspot, #spirit-btn, #hint, #btn-sleep, #btn-lock")) {
        const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!e.contains(hit)) out.push([x, y, e.id || e.dataset.node, hit && (hit.id || hit.className)]);
      }
    }
    return out;
  });
  check(`${width}px: a tap on the middle of every spot, guest and button in the full scene reaches it`, covered.length === 0, covered);
  await g.done(`touch ${width}px`);
}

console.log("\n[saved at once]");
{
  const g = await camp();
  const same = () => g.page.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)), S = EMBERHAVEN.state(); return Object.keys(d).filter((x) => x !== "v" && JSON.stringify(d[x]) !== JSON.stringify(S[x])); }, SAVE);
  const acts = {
    gather: () => g.tap('[data-node="berry"]'), cook: async () => { await g.set({ bag: { ...EMPTY, berry: 3 } }); await g.tap('[data-cook="berryplate"]'); await g.run(900); },
    build: async () => { await g.set({ bag: { ...EMPTY, wood: 3 } }); await g.tap('[data-craft="chime"]'); }, "change tab": () => g.tap("#tab-roster"), sound: () => g.tap("#btn-sound"),
    "guest arrives": () => g.page.evaluate(() => arrive()), chat: () => g.tap("#btn-chat"),
    "serve and gift": async () => { await g.guest("kappa", "berryplate"); await g.tap("#btn-serve"); await g.run(1600); }, sleep: () => g.tap("#btn-sleep"),
  };
  for (const [name, act] of Object.entries(acts)) { await act(); eq(`${name}: nothing left unsaved`, await same(), []); }
  await g.page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
  await g.set({ nodeCd: { berry: 0 }, bag: { ...EMPTY } }); await g.tap('[data-node="berry"]'); await g.tap("#tab-cook");
  eq("storage full: the camp still plays", [(await g.S()).bag.berry, (await g.S()).tab], [2, "cook"]);
  await g.done("saved at once");
}

console.log("\n[long play]");
{
  // a player who only taps what is on the screen, from a new camp; the seed makes a failure repeatable
  const g = await camp({ init: () => { let s = 7; window.__seed = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; Math.random = window.__seed; } });
  const wrong = new Set(); let most = 0;
  for (let i = 0; i < 700; i++) {
    const r = await g.page.evaluate(() => {
      const S = EMBERHAVEN.state(), out = [];
      const go = (sel) => { const all = [...document.querySelectorAll(sel)].filter((e) => !e.disabled); if (all.length) all[Math.floor(window.__seed() * all.length)].click(); return all.length; };
      go("#hotlayer .ready"); go("#btn-chat");
      if (S.visitor && !S.visitor.served) go("#btn-serve") || go(`[data-cook="${S.visitor.want}"]`);
      go("[data-craft]"); if (window.__seed() < 0.01) go("#btn-sleep");
      const goods = [...Object.values(S.bag), ...Object.values(S.dishes), ...Object.values(S.nodeCd)];
      if (goods.some((v) => !Number.isInteger(v) || v < 0)) out.push("a count is negative or not whole");
      if (Object.values(S.hearts).some((v) => v < 0 || v > 5)) out.push("hearts outside 0 to 5");
      if (Object.values(S.hearts).reduce((a, b) => a + b, 0) !== S.totalHearts) out.push("the heart total is not the sum of the friends");
      if (/undefined|NaN|null|\{\w\}/.test(document.body.innerText + [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).join())) out.push("undefined, NaN, null or an unfilled {blank} on the page");
      return { out, fx: document.querySelectorAll("#fxlayer > *, #poplayer > *").length };
    });
    r.out.forEach((x) => wrong.add(x)); most = Math.max(most, r.fx);
    await g.run(2000);
  }
  const s = await g.S();
  check("the camp's sums and texts hold all the way", wrong.size === 0, [...wrong]);
  check("the lessons end, all four decorations get built and a friend reaches 5 hearts", s.tutDone && Object.keys(s.placed).length === 4 && Object.values(s.hearts).includes(5), { day: s.day, tut: s.tut, placed: s.placed, hearts: s.hearts });
  check("effects are cleaned up and the log stays at 5 lines", most < 80 && s.log.length <= 5, { most, log: s.log.length });
  await g.done("long play");
}

console.log("\n[known bugs]");
{
  let g = await camp();
  await g.set({ ...QUIET, dishes: { berryplate: 2 }, bag: { ...EMPTY } });
  await g.guest("kappa", "berryplate");
  await g.tap("#btn-serve"); await g.tap("#btn-serve"); await g.run(1600);
  let s = await g.S();
  known("one guest is served once (two quick taps, two dishes)", s.dishes.berryplate === 1 && s.hearts.kappa === 2 && s.bag.jade === 1, { dishesLeft: s.dishes.berryplate, hearts: s.hearts.kappa, jade: s.bag.jade });
  await g.done("double serve");

  g = await camp();
  await g.set({ ...QUIET, dishes: { berryplate: 1 } });
  await g.guest("kappa", "berryplate");
  await g.tap("#btn-serve"); await g.run(500); await g.tap("#btn-sleep"); await g.run(10000);
  const locked = await g.page.evaluate(() => ({ card: !document.getElementById("ceremony").hidden, locked: EMBERHAVEN.lock().locked() }));
  known("the new day locks the view again (Sleep within 1.6s of serving)", !locked.card && locked.locked, locked);
  await g.done("serve then Sleep");

  g = await camp();
  await g.set({ ...QUIET, dishes: { berryplate: 1 }, bag: { ...EMPTY } });
  await g.guest("kappa", "berryplate");
  await g.tap("#btn-serve"); await g.run(500);
  await g.page.reload({ waitUntil: "load" }); await g.run(3000);
  s = await g.S();
  known("the jade gift survives a reload within 1.6s of serving", s.bag.jade >= 1 && s.visitor === null, { jade: s.bag.jade, guest: s.visitor });
  await g.done("serve then reload");

  g = await camp();
  await g.set({ ...QUIET, bag: { ...EMPTY, berry: 3 }, dishes: {} });
  await g.tap('[data-cook="berryplate"]'); await g.tap('[data-node="wood"]');
  await g.page.reload({ waitUntil: "load" }); await g.run(2000);
  s = await g.S();
  known("cooking survives a reload (cook, gather, reload within 0.9s)", s.dishes.berryplate === 1 || s.bag.berry === 3, { dishes: s.dishes, berry: s.bag.berry });
  await g.done("cook then reload");

  g = await camp();
  await g.set({ ...QUIET, placed: { lantern: true, chime: true }, dishes: { feast: 1, berryplate: 1 } });
  await g.guest("kappa", "feast"); await g.tap("#btn-serve"); const other = (await g.S()).hearts.kappa;
  known("the warmth heart is for a favourite dish only, as decor_sub says", other === 2, { heartsForNonFavourite: other });
  await g.done("warmth heart");

  g = await camp();
  await g.set({ tut: 4, tab: "cook" }); await g.tap("#btn-sleep"); await g.run(1000);
  const left = await g.page.evaluate(() => ({ done: EMBERHAVEN.state().tutDone, still: [...document.querySelectorAll(".teach")].map((e) => e.id || e.dataset.node) }));
  known("the pulse stops when the lessons are over", left.done && left.still.length === 0, left);
  await g.done("pulse after the lessons");

  g = await camp();
  await g.set({ tut: 1, tab: "roster" }); await g.tap("#tab-cook");
  const next = await g.page.evaluate(() => [...document.querySelectorAll(".teach")].map((e) => e.id || "cook button"));
  known("opening the pulsing tab moves the pulse to the button inside", next.join() === "cook button", next);
  await g.done("pulse after a tab change");

  g = await camp();
  await g.set({ ...QUIET, nextVisitIn: 2 }); await g.run(3000);
  const seen = await g.page.evaluate(() => ({ guest: !!EMBERHAVEN.state().visitor, shown: document.getElementById("hint").getAttribute("aria-label"), right: plain(hintNow().text) }));
  known("the hint speaks of a guest as soon as they arrive", seen.guest && seen.shown === seen.right, seen);
  await g.done("hint on arrival");

  g = await camp();
  const never = await g.page.evaluate(() => {
    const S = EMBERHAVEN.state(), came = new Set();
    DECORS.forEach((d) => { S.placed[d.id] = true; });
    for (S.phase = 0; S.phase < 4; S.phase++) for (const r of [0, 0.2, 0.4, 0.6, 0.8, 0.99]) { window.__rnd = r; came.add(pickVisitor().id); }
    return SPIRITS.map((x) => x.id).filter((x) => !came.has(x));
  });
  known("with all four decorations built, every spirit can still visit", never.length === 0, { neverComeAgain: never });
  await g.done("guests in a finished camp");
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bug(s) still in the game`);
process.exit(failed ? 1 : 0);
