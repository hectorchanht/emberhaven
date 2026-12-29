// Emberhaven rules test: what the player owns and earns. Gather, cook, build, guests, the day clock, the
// tutorial, the save and the tester code, played in the real page with a paused clock and a fixed Math.random.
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
async function camp({ save, storageBlocked } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("**/*", (r) => {
    const u = r.request().url();
    if (u === URL_) return r.fulfill({ contentType: "text/html", body: HTML });
    if (u === LOCK_URL) return r.fulfill({ contentType: "text/javascript", body: LOCK_JS });
    return r.abort(); // the rules must hold without the glyph and settings libs
  });
  await page.addInitScript(({ save, storageBlocked, SAVE }) => {
    window.__rnd = 0; Math.random = () => window.__rnd;
    if (storageBlocked) Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    else if (save !== undefined && !sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem(SAVE, save); }
  }, { save, storageBlocked, SAVE });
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
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bug(s) still in the game`);
process.exit(failed ? 1 : 0);
