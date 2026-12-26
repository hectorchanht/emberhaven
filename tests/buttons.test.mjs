// One button source (conv-676): a button's look is `.btn` + one variant in index.html; other classes only place it.
// Fails if broken:
//   (a) a rule outside the .btn family paints a class or id that a "do it" button wears, or a button carries a painted inline style
//   (b) at 320x640, light and dark, a .btn has neither a fill nor a border that stands out from what is behind it (1.2:1)
//   (c) a control that must be a .btn (cook, build, chat, serve, go cook, sleep, hint, sound, roster) is not one
//   node tests/buttons.test.mjs [--live]     --file <html> judges another build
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
const MUST = ["#btn-sound", "#hint", "#btn-sleep", "[data-cook]", "[data-craft]", "#btn-chat", "#btn-serve", "#btn-goto-cook", "#roster [data-spirit]"];

async function suite(colorScheme) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, colorScheme, reducedMotion: "reduce", hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.EMBERHAVEN && document.getElementById("dgsGear"), null, { timeout: 15000 });
  const seen = new Set(), notBtn = new Set(), painted = new Set(), weak = new Set();
  for (const dish of [1, 0]) for (const tab of ["cook", "visitor", "decor", "roster"]) {
    await page.evaluate((n) => { const S = window.EMBERHAVEN.state(); S.tutDone = true; S.tut = 5; S.chatted = {}; S.bag = { berry: 12, mush: 3, fish: 4, herb: 5, wood: 8, stone: 3, jade: 2 }; S.visitor = null; arrive(); S.dishes = n ? { [S.visitor.want]: 1 } : {}; renderAll(); }, dish);
    await page.click(`#tab-${tab}`);
    const r = await page.evaluate((MUST) => {
      const out = { seen: [], notBtn: [], painted: [], weak: [] };
      const cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
      const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
      const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const behind = (el) => { const st = []; for (let p = el; p; p = p.parentElement) { const c = rgba(getComputedStyle(p).backgroundColor); st.push(c); if (c[3] > 0.99) break; } return st.reverse().reduce((b, c) => over(c, b), [255, 255, 255]); };
      const paints = (st) => (st.backgroundColor && !/^(transparent|initial)$/.test(st.backgroundColor)) || (st.background && !/^(none|transparent)/.test(st.background)) || (st.borderTopStyle && !/^(none|initial)$/.test(st.borderTopStyle)) || (st.border && !/^(none|0)/.test(st.border)) || (st.boxShadow && st.boxShadow !== "none");
      const rules = []; const walk = (l) => { for (const r of l) r.selectorText ? rules.push(r) : r.cssRules && walk(r.cssRules); };
      for (const s of document.styleSheets) if (!s.href && s.ownerNode.closest("head") && s.cssRules[0] && s.ownerNode.textContent.includes("--jade-deep")) walk(s.cssRules);
      for (const m of MUST) for (const e of document.querySelectorAll(m)) {
        out.seen.push(m);
        if (!e.classList.contains("btn")) out.notBtn.push(m);
        if (paints(e.style)) out.painted.push(`${m} inline style`);
        for (const r of rules) if (paints(r.style)) for (const sel of r.selectorText.split(",")) if (!/:(hover|focus|active|disabled)/.test(sel) && !/\.btn(-[\w]+)*$/.test(sel.trim()) && !/\.teach$/.test(sel.trim()) && e.matches(sel)) out.painted.push(`${m} by "${sel.trim()}"`);
        const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue;
        const s = getComputedStyle(e), bg = behind(e.parentElement), fill = over(rgba(s.backgroundColor), bg), edge = parseFloat(s.borderTopWidth) >= 1 && s.borderTopStyle !== "none" ? over(rgba(s.borderTopColor), bg) : bg;
        if (Math.max(ratio(fill, bg), ratio(edge, bg)) < 1.2) out.weak.push(m);
      }
      return out;
    }, MUST);
    r.seen.forEach((x) => seen.add(x)); r.notBtn.forEach((x) => notBtn.add(x)); r.painted.forEach((x) => painted.add(x)); r.weak.forEach((x) => weak.add(x));
  }
  check(`${colorScheme}: every button of the list was on a screen`, MUST.every((m) => seen.has(m)), MUST.filter((m) => !seen.has(m)).join(" "));
  check(`${colorScheme}: they all wear .btn`, !notBtn.size, [...notBtn].join(" "));
  check(`${colorScheme}: only the .btn family paints them`, !painted.size, [...painted].join("; "));
  check(`${colorScheme}: each has a fill or border that shows at 320px`, !weak.size, [...weak].join(" "));
  await ctx.close();
}

try { await Promise.all([suite("light"), suite("dark")]); }
catch (e) { failed++; console.log("  FAIL the run stopped: " + (e.stack || e)); }
await browser.close(); if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
