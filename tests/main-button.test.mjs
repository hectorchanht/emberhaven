// Emberhaven — one docked main button that does the next thing, and a heart that is not the danger red (Supercell quality gate S1/S4).
//   node tests/main-button.test.mjs [--file other.html | --live]
// Fails if broken:
//   (a) the main button is missing, off screen, not the biggest button, or there on some tabs only (320x568 and 390x844);
//   (b) tapping only it does not gather, cook and serve a guest, in that order, from a fresh save;
//   (c) a guest who has eaten can be served twice by fast taps;
//   (d) the button locks anything: the camp spots, tabs and the hint still work by hand while it asks for something else;
//   (e) the heart colour is close to the danger red, or a short ingredient wears the heart colour.
import path from "node:path";
import { chromium } from "playwright";

const opt = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
const file = path.resolve(opt("--file") || new URL("../index.html", import.meta.url).pathname), url = process.argv.includes("--live") ? "https://emberhaven.dawnstudio.app/" : "http://emberhaven.test/";
let bad = 0;
const check = (name, ok, got) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " — " + JSON.stringify(got)}`); if (!ok) bad++; };
const browser = await chromium.launch();
try {
  for (const [width, height] of [[320, 568], [390, 844]]) {
    const at = `${width}x${height}`, ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
    await ctx.route(/cloudflareinsights|posthog|fonts\./, (r) => r.abort());
    await ctx.route("http://emberhaven.test/**", (r) => new URL(r.request().url()).pathname === "/" ? r.fulfill({ path: file, contentType: "text/html" }) : r.fulfill({ status: 404 }));
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(url); await page.waitForFunction(() => window.DawnGlyph && document.querySelector("[data-node]"));
    if (!(await page.$("#cta"))) { check(`(a) ${at}: there is a main button`, false); await ctx.close(); continue; }
    for (const tab of ["cook", "visitor", "decor", "roster"]) {
      const m = await page.evaluate((t) => { switchTab(t); const size = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; }, c = document.getElementById("cta"), r = c.getBoundingClientRect();
        const big = [...document.querySelectorAll(".btn-solid")].sort((a, b) => size(b) - size(a))[0];
        return { h: r.height, inside: r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, biggest: big === c, hit: c.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)), glyph: !!c.querySelector("svg"), name: c.getAttribute("aria-label"), panel: document.querySelector(".panel.on").getBoundingClientRect().height }; }, tab);
      check(`(a) ${at} ${tab}: docked, in view, the biggest, signed and named`, m.h >= 56 && m.inside && m.biggest && m.hit && m.glyph && m.name, m);
      check(`(a) ${at} ${tab}: the panel above keeps 100px or more`, m.panel >= 100, m.panel);
    }
    // (b) nothing but the main button; the guest's knock is the only thing brought forward
    await page.evaluate(() => { switchTab("cook"); S.nextVisitIn = 1; });
    const acts = []; let n = 0;
    for (; n < 40 && !(await page.evaluate(() => S.flags.served)); n++) {
      await page.evaluate(() => { for (const k in S.nodeCd) S.nodeCd[k] = 0; renderAll(); });
      await page.waitForFunction(() => !document.getElementById("cta").disabled, null, { timeout: 5000 });
      acts.push(await page.evaluate(() => document.getElementById("cta").dataset.act)); await page.tap("#cta");
      await page.waitForTimeout(150); await page.waitForFunction(() => !document.querySelector("[data-cook].busy"), null, { timeout: 4000 });
    }
    const first = ["gather", "cook", "serve"].map((a) => acts.indexOf(a));
    check(`(b) ${at}: gather, cook, serve, with the main button alone (${n} taps)`, first.every((i) => i >= 0) && first[0] < first[1] && first[1] < first[2] && n <= 12, acts);
    // (c)
    const twice = await page.evaluate(() => { S.visitor = { id: SPIRITS[0].id, want: RECIPES[0].id, served: false, x: 30, y: 65 }; S.dishes[RECIPES[0].id] = 2; const was = S.flags.served; serve(); serve(); return { served: S.flags.served - was, left: S.dishes[RECIPES[0].id], off: document.getElementById("cta").disabled }; });
    check(`(c) ${at}: one dish per visit, the button rests meanwhile`, twice.served === 1 && twice.left === 1 && twice.off, twice);
    // (d)
    await page.waitForFunction(() => !S.visitor, null, { timeout: 5000 });
    const free = await page.evaluate(() => { for (const k in S.nodeCd) S.nodeCd[k] = 0; renderAll(); const was = S.bag.stone || 0; document.querySelector('[data-node="stone"]').click(); document.querySelector('[data-tab="roster"]').click(); const tab = S.tab; document.getElementById("hint").click(); return { stone: (S.bag.stone || 0) - was, tab, help: document.getElementById("info").open }; });
    check(`(d) ${at}: spots, tabs and the hint work by hand`, free.stone === 1 && free.tab === "roster" && free.help, free);
    check(`${at}: no page errors`, !errors.length, errors);
    await ctx.close();
  }
  for (const colorScheme of ["light", "dark"]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme });
    await ctx.route(/cloudflareinsights|posthog|fonts\./, (r) => r.abort());
    await ctx.route("http://emberhaven.test/**", (r) => new URL(r.request().url()).pathname === "/" ? r.fulfill({ path: file, contentType: "text/html" }) : r.fulfill({ status: 404 }));
    const page = await ctx.newPage(); await page.goto(url); await page.waitForSelector(".need.lack");
    const c = await page.evaluate(() => {
      const px = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const lab = (css) => { px.fillStyle = css; px.fillRect(0, 0, 1, 1); const [r, g, b] = [...px.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => (v /= 255) > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
        const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
      const a = lab(getComputedStyle(document.getElementById("st-hearts")).backgroundColor), b = lab(getComputedStyle(document.querySelector(".need.lack")).borderTopColor);
      return Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    });
    check(`(e) ${colorScheme}: heart and "short of" are 30 or more apart (CIE76)`, c >= 30, c);
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(bad ? `${bad} FAILED` : "main-button ok"); process.exit(bad ? 1 : 0);
