// Emberhaven edges test: what sits around the rules of game.test.mjs. The main button in every lesson, a second tab,
// a save from a newer build, both copies unreadable, a shared lib that does not load, play by keyboard, a phone that
// slept, reduced motion, the language a visitor arrives with, what the analytics send, and the not-found page.
//
//   node tests/edges.test.mjs                  this repo's index.html
//   node tests/edges.test.mjs --file <html>    another build (--webkit: Safari's engine)
import { camp, check, eq, known, finish, kept, url, EMPTY, QUIET, KEY } from "./helpers/camp.mjs";
import { read } from "./helpers/files.mjs";

const LIVE = "https://emberhaven.dawnstudio.app/";
const cta = (g) => g.page.evaluate(() => { const b = document.getElementById("cta"); return [b.dataset.act, b.disabled]; });
const fed = { id: "kappa", want: "berryplate", served: false, x: 29, y: 65 };

console.log("\n[main button]");
{
  const g = await camp();
  const rest = { berry: 9, mush: 9, herb: 9, fish: 9, wood: 9, stone: 9 }, awake = { berry: 0, mush: 0, herb: 0, fish: 0, wood: 0, stone: 0 };
  const cases = [
    ["lesson 1: gather", { tut: 0 }, ["gather", false]],
    ["lesson 2: cook", { tut: 1, bag: { ...EMPTY, berry: 2, herb: 1 } }, ["cook", false]],
    ["lesson 4: build when it can be paid", { tut: 3, bag: { ...EMPTY, wood: 1, stone: 2 } }, ["craft", false]],
    ["lesson 4: gather when it cannot", { tut: 3 }, ["gather", false]],
    ["lesson 5: sleep", { tut: 4 }, ["sleep", false]],
    ["a guest and the dish: serve", { ...QUIET, visitor: fed, dishes: { berryplate: 1 } }, ["serve", false]],
    ["a guest, the goods: cook", { ...QUIET, visitor: fed, bag: { ...EMPTY, berry: 3 } }, ["cook", false]],
    ["a guest, nothing: gather", { ...QUIET, visitor: fed }, ["gather", false]],
    ["a guest who is eating: wait", { ...QUIET, visitor: { ...fed, served: true } }, ["wait", true]],
    ["every spot rests: wait", { ...QUIET, nodeCd: rest }, ["wait", true]],
    ["every dish is ready: gather", { ...QUIET, dishes: { berrytea: 1, grillfish: 1, mushsoup: 1, berryplate: 1, feast: 1 } }, ["gather", false]],
  ];
  for (const [name, patch, want] of cases) {
    await g.set({ tutDone: false, visitor: null, nextVisitIn: 99999, dishes: {}, placed: {}, bag: { ...EMPTY }, nodeCd: { ...awake }, ...patch });
    eq(name, await cta(g), want);
  }
  await g.set({ ...QUIET, visitor: { ...fed, want: "mushsoup" }, dishes: {}, bag: { ...EMPTY, mush: 1, herb: 9 }, nodeCd: { ...awake } });
  await g.tap("#cta");
  eq("it gathers what the guest's dish is short of, not anything else", (await g.S()).bag, { ...EMPTY, mush: 3, herb: 9 });
  await g.set({ ...QUIET, bag: { ...EMPTY }, nodeCd: { ...rest, wood: 2 } });
  await g.run(2000);
  eq("it wakes up when the first spot has rested", await cta(g), ["gather", false]);
  await g.set({ tut: 3, tutDone: false, tab: "cook", placed: {}, bag: { ...EMPTY, wood: 1, stone: 2 } });
  await g.tap("#cta");
  let s = await g.S();
  eq("building through it pays the cost and ends the lesson", [s.placed.lantern, s.bag.wood, s.bag.stone, s.tab, s.tut], [true, 0, 0, "decor", 4]);
  const day = s.day; await g.tap("#cta"); s = await g.S();
  eq("sleeping through it: next day, lessons over", [s.day, s.tutDone], [day + 1, true]);
  await g.done("main button");

  const r = await camp({ seed: { [KEY]: kept({ day: 2, ...QUIET, visitor: { ...fed, served: true }, nextVisitIn: 20 }) } });
  await r.run(5000);
  known("a reload while the guest eats does not leave the main button dead", !(await cta(r))[1], { button: await cta(r), guest: (await r.S()).visitor });
  await r.done("reload while the guest eats");
}

console.log("\n[save, other copies]");
{
  const a = await camp({ seed: { [KEY]: kept({ day: 3, ...QUIET, bag: { ...EMPTY } }) } });
  const b = await a.tab();
  await b.set({ bag: { ...EMPTY, jade: 9 } });
  await b.page.evaluate(() => { S.pack = true; saveGame(); });
  await a.tap('[data-node="berry"]');
  const d = (await a.stored()).data;
  check("two tabs: a pack got in one is not lost by playing in the other", d.pack === true, d.pack);
  known("two tabs: goods got in one are not lost by playing in the other", d.bag.jade === 9, { jadeSaved: d.bag.jade, jadeEarned: 9 });
  await a.done("two tabs");

  const n = await camp({ seed: { [KEY]: kept({ day: 50, ...QUIET, bag: { ...EMPTY, jade: 7 }, pet: "fox" }, 2) } });
  await n.tap('[data-node="berry"]');
  const k = await n.stored();
  eq("a save from a newer build: played on, its number and its unknown fields kept", [k.v, k.data.day, k.data.pet, k.data.bag.jade, k.data.bag.berry], [2, 50, "fox", 7, 2]);
  await n.done("newer save");

  const c = await camp({ seed: { [KEY]: "{broken", [KEY + ".bak"]: "{also" } });
  const txt = await c.page.evaluate((key) => [S.day, localStorage.getItem(key + ".corrupt"), document.getElementById("toast").textContent.includes(DawnSave.TEXT.reset[S.lang])], KEY);
  eq("both copies unreadable: a new camp, the old text kept, the player told", txt, [1, "{broken", true]);
  await c.done("both copies unreadable");
}

console.log("\n[a shared lib is down]");
{
  const g = await camp({ libs: ["dawn-focus-lock"] });
  const told = await g.page.evaluate(() => document.getElementById("toast").textContent.includes(SAVE_LOST[S.lang]) && document.getElementById("toast").classList.contains("show"));
  await g.tap('[data-node="berry"]');
  eq("save lib down: the camp plays and says that nothing is kept", [told, (await g.S()).bag.berry], [true, 4]);
  await g.done("save lib down");
  const p = await camp(); await p.set(QUIET); await p.run(2000);
  eq("pack lib down: no card, the camp plays", await p.page.evaluate(() => [document.querySelector("#dawnPack").childElementCount, document.querySelector('[data-node="wood"]').disabled]), [0, false]);
  await p.done("pack lib down");
  const v = await camp({ libs: true });
  const line = await v.page.evaluate(() => packValue());
  // 30 wood, 8 berry, 6 shroom, 4 fish, 6 herb at the spots' own yield and rest: 330 + 104 + 96 + 152 + 90 seconds
  check("the pack's value line states the real gathering time, 13 minutes, in four languages", ["zh", "en", "ja", "ko"].every((l) => / 13 ?(分|minutes|분)/.test(line[l])), line);
  await v.done("pack value");
}

console.log("\n[keyboard]");
{
  const g = await camp({ seed: { [KEY]: kept({ day: 2, ...QUIET, visitor: fed, nextVisitIn: 20, bag: { ...EMPTY, berry: 1 } }) } });
  await g.page.focus("#cta");
  const acts = [];
  for (let i = 0; i < 3; i++) { acts.push((await cta(g))[0]); await g.page.keyboard.press("Enter"); await g.run(1000); if (await g.page.evaluate(() => document.activeElement.id !== "cta")) { acts.push("focus lost"); await g.page.focus("#cta"); } }
  const s = await g.S();
  eq("Enter on the main button gathers, cooks and serves", [acts.filter((x) => x !== "focus lost"), s.flags.served], [["gather", "cook", "serve"], 1]);
  await g.run(1600);
  for (const sel of ['[data-node="wood"]', "#tab-decor", "#btn-sleep"]) { await g.page.focus(sel); check(`${sel} can hold the focus`, await g.page.evaluate((q) => document.activeElement === document.querySelector(q), sel)); }
  await g.set({ nodeCd: { stone: 0, wood: 0 } }); await g.page.focus('[data-node="wood"]'); await g.page.keyboard.press("Enter");
  eq("Enter on a spot gathers", (await g.S()).bag.wood, 2);
  const on = await g.page.evaluate(() => document.activeElement.dataset.node || document.activeElement.tagName);
  known("the focus stays on the spot after gathering by keyboard", on === "wood", { focusIsOn: on });
  await g.set({ nodeCd: { stone: 9, wood: 0 } }); await g.page.focus('[data-node="wood"]'); await g.run(1000);
  const later = await g.page.evaluate(() => document.activeElement.dataset.node || document.activeElement.tagName);
  known("the focus stays on a spot while another one rests", later === "wood", { focusIsOn: later });
  await g.done("keyboard");
}

console.log("\n[a phone that slept]");
{
  const g = await camp();
  await g.set({ ...QUIET, nextVisitIn: 500, phase: 1, phaseT: 10, nodeCd: { berry: 20 } });
  await g.run(2000);
  const before = await g.S();
  await g.ctx.clock.fastForward("08:00:00"); // timers fire once, as after a real sleep
  const s = await g.S();
  eq("eight hours asleep: the camp paused, nothing was missed", [s.day, s.phase, s.phaseT - before.phaseT <= 1, before.nodeCd.berry - s.nodeCd.berry <= 1], [before.day, 1, true, true]);
  await g.done("slept");
}

console.log("\n[reduced motion]");
{
  // what moves for ever on the page, in a camp with every moving part on it
  const moving = async (reducedMotion) => {
    const g = await camp({ reducedMotion, libs: true });
    await g.set({ tut: 2, phase: 3, visitor: fed, bag: { ...EMPTY, berry: 3 }, dishes: { berryplate: 1 }, placed: { lantern: true } });
    await g.tap('[data-cook="berryplate"]'); await g.run(100);
    const out = await g.page.evaluate(() => [...new Set(document.getAnimations().filter((a) => a.effect.getComputedTiming().iterations === Infinity).map((a) => a.animationName || "script"))].sort());
    await g.done(`motion ${reducedMotion}`); return out;
  };
  const [full, less] = [await moving("no-preference"), await moving("reduce")];
  check("the camp moves for a player who allows it (this check can see motion)", full.length >= 4, full);
  eq("nothing moves for ever for a player who asked for less", less, []);
}

console.log("\n[language on arrival]");
{
  const g = await camp({ libs: ["dawn-save", "dawn-focus-lock", "dawn-lang"], at: url + "?lang=ja" });
  eq("a visitor sent here in Japanese gets Japanese", [(await g.S()).lang, await g.page.evaluate(() => document.documentElement.lang)], ["ja", "ja"]);
  await g.tap("[data-lang=ko]");
  await g.page.goto(url, { waitUntil: "load" });
  eq("a later choice wins on the next visit", (await g.S()).lang, "ko");
  await g.done("language on arrival");
}

console.log("\n[analytics]");
{
  // nothing leaves this machine: every address but the page and the named libs is cut off, and the beacon is a stand-in
  const init = () => { window.__sent = []; navigator.sendBeacon = (u, b) => { b.text().then((t) => window.__sent.push([u, JSON.parse(t)])); return true; }; };
  const quiet = await camp({ init }); await quiet.run(20000);
  eq("another host than the live one is never counted", await quiet.page.evaluate(() => [window.__sent.length, DA._state.inited, localStorage.getItem("dawn-anon-id")]), [0, false, null]);
  await quiet.done("analytics off the live host");

  const g = await camp({ init, at: LIVE }); await g.run(6000);
  const sent = await g.page.evaluate(() => window.__sent), ev = sent.flatMap(([, x]) => x.batch);
  check("the live host counts a visit as emberhaven, a game", ev.some((e) => e.event === "session_start") && ev.every((e) => e.properties.game === "emberhaven" && e.properties.product_type === "game"), ev.map((e) => e.event));
  check("no address, place or person goes with it", ev.length > 0 && ev.every((e) => e.properties.$ip === "0.0.0.0" && e.properties.$geoip_disable === true && e.properties.$process_person_profile === false), ev[0]);
  await g.done("analytics on the live host");

  const dnt = await camp({ at: LIVE, init: `(${init})(); Object.defineProperty(navigator, "doNotTrack", { get: () => "1" });` }); await dnt.run(20000);
  eq("Do Not Track: nothing is sent, no id is made", await dnt.page.evaluate(() => [window.__sent.length, localStorage.getItem("dawn-anon-id")]), [0, null]);
  await dnt.done("Do Not Track");
}

console.log("\n[not-found page]");
for (const script of ["down", "up"]) {
  const g = await camp({ libs: script === "up" ? true : [] });
  await g.ctx.route(url + "lost", (r) => r.fulfill({ status: 404, contentType: "text/html", body: read("404.html") }));
  await g.page.goto(url + "lost", { waitUntil: "load" });
  const home = g.page.locator('a[href="/"]').first();
  check(`its shared script ${script}: the way home is on screen`, await home.isVisible());
  await home.click(); await g.page.waitForFunction(() => window.EMBERHAVEN, null, { timeout: 5000 }).catch(() => {});
  eq(`its shared script ${script}: a tap opens the camp`, await g.page.evaluate(() => [location.pathname, !!window.EMBERHAVEN]), ["/", true]);
  await g.done(`not-found page, script ${script}`);
}

await finish("edges");
