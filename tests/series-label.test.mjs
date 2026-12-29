// Series label gate: the series name comes first, the game name after.
// Ruling: Hector 2026-11-30 (系列總名定案), shipped in 5954588; index: .planning/rulings.md
// Pure fs checks, no deps: node tests/series-label.test.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const LABEL = "JadeFall 系列 — 營火 Emberhaven";
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok   " : "FAIL ") + msg); if (!cond) fails++; };
const read = (f) => readFileSync(join(root, f), "utf8");
const only = (name, found) => ok(found.length === 1 && found[0] === LABEL, `${name} is "${LABEL}", once (found ${JSON.stringify(found)})`);

const html = read("index.html").replace(/<!--[\s\S]*?-->/g, "");
const head = html.slice(0, html.indexOf("</head>"));
const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, "i")) || [])[2];
const metas = head.match(/<meta\b[^>]*>/gi) || [];
const meta = (key) => metas.filter((t) => (attr(t, "property") ?? attr(t, "name")) === key).map((t) => attr(t, "content"));
only("<title>", [...head.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => m[1].trim()));
only("og:title", meta("og:title"));
only("twitter:title", meta("twitter:title"));
ok(!/document\.title\s*=(?!=)/.test(html), "no script overwrites the tab title");

const manifest = JSON.parse(read("manifest.webmanifest"));
only("manifest name", [manifest.name]);
ok(/^JadeFall 系列/.test(manifest.description || ""), "manifest description opens with the series name");

for (const [file, lead] of [["README.md", "**JadeFall 系列（玉降系列）**"], ["README.en.md", "**JadeFall series (玉降系列)**"]]) {
  const line = read(file).split("\n").find((l) => l.startsWith(lead));
  ok(!!line && line.includes("`" + LABEL + "`"), `${file} has the series paragraph with the full label`);
}
if (fails) { console.error(`series label gate: ${fails} failure(s)`); process.exit(1); }
console.log("series label gate: all checks passed");
