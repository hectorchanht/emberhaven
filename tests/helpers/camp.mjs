// Helper, not a test: a camp in the real page with a paused clock and a fixed Math.random, for the suites that play it.
//   --file <html>   another build        --webkit   Safari's engine instead of Chromium
import * as playwright from "playwright";
import { readFileSync } from "node:fs";
import { check, failures, file, url } from "./page.mjs";

export { check, url };
export const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
let bugs = 0;
/** Pins a bug that is still in the game: prints BUG, does not fail the run. Once fixed it fails and asks for check(). */
export const known = (name, ok, detail) => {
  if (ok) check(`${name}: this known bug is fixed, turn known() into check()`, false);
  else { bugs++; console.log(`BUG  ${name} — ${JSON.stringify(detail)}`); }
};

/** Where the camp is kept: the shared Dawn Save envelope, and the key of the builds before 2027-01-01. */
export const KEY = "emberhaven.save", OLD = "yinghuo-save-v1";
export const kept = (data, v = 1) => JSON.stringify({ v, data });
export const EMPTY = { berry: 0, mush: 0, fish: 0, herb: 0, wood: 0, stone: 0, jade: 0 };
export const QUIET = { tut: 5, tutDone: true, visitor: null, nextVisitIn: 99999 };

const html = readFileSync(file, "utf8"), LIB = "https://dawnstudio.app/lib/", cache = new Map();
const lib = (u) => { if (!cache.has(u)) cache.set(u, fetch(u, { cache: "no-store" }).then(async (r) => { if (!r.ok) throw new Error(`${u} answered ${r.status}`); return r.text(); })); return cache.get(u); };
const browser = await playwright[process.argv.includes("--webkit") ? "webkit" : "chromium"].launch();

/** A camp of its own. seed: { key: text } put in localStorage before the first boot. libs: names of the shared libs that
 *  load, or true for all; the rest of the web is always cut off. init: runs in the page before the game's own scripts.
 *  requests: gets every address the page asked for. */
export async function camp({ seed = {}, storageBlocked, libs = ["dawn-focus-lock", "dawn-save"], init, at = url, width = 390, height = 844, reducedMotion = "reduce", requests = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion });
  await ctx.route("**/*", async (r) => {
    const u = r.request().url(); requests.push(u);
    if (u.split("?")[0] === at.split("?")[0]) return r.fulfill({ contentType: "text/html", body: html });
    if (u.startsWith(LIB) && (libs === true || libs.includes(u.slice(LIB.length).split("/")[0]))) return r.fulfill({ contentType: "text/javascript", body: await lib(u) });
    return r.abort();
  });
  await ctx.addInitScript(({ seed, storageBlocked }) => {
    window.__rnd = 0; Math.random = () => window.__rnd;
    if (storageBlocked) Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    else if (!localStorage.getItem("test-seeded")) { localStorage.setItem("test-seeded", "1"); for (const k in seed) localStorage.setItem(k, seed[k]); }
  }, { seed, storageBlocked });
  if (init) await ctx.addInitScript(init);
  await ctx.clock.install({ time: new Date("2026-01-01T08:00:00Z") });
  await ctx.clock.pauseAt(new Date("2026-01-01T09:00:00Z"));
  /** Opens the camp in a tab; a second call is a second tab of the same player. */
  async function tab() {
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(at, { waitUntil: "load" });
    const g = {
      page, errors, ctx, tab,
      run: (ms) => ctx.clock.runFor(ms),
      S: () => page.evaluate(() => JSON.parse(JSON.stringify(EMBERHAVEN.state()))),
      set: (patch) => page.evaluate((p) => { Object.assign(EMBERHAVEN.state(), p); renderAll(); }, patch),
      tap: (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return "missing"; if (el.disabled) return "disabled"; el.click(); return "ok"; }, sel),
      stored: (k = KEY) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), k),
      guest: (id, want) => g.set({ visitor: { id, want, served: false, x: 29, y: 65 }, tab: "visitor" }),
      reload: () => page.reload({ waitUntil: "load" }),
      done: async (label) => { check(`${label}: no page errors`, errors.length === 0, errors); await ctx.close(); },
    };
    return g;
  }
  return tab();
}
/** Last line of a suite. */
export async function finish(name) {
  await browser.close();
  console.log(`\n${name}: ${failures() ? `${failures()} FAILED` : "ok"}, ${bugs} known bug(s) still in the game`);
  process.exit(failures() ? 1 : 0);
}
