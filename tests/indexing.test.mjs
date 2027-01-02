// Indexing gate: canonical + robots + sitemap must stay crawlable; the share card, the install manifest and
// the not-found page must be whole.
// Pure fs checks, no deps: node tests/indexing.test.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok   " : "FAIL ") + msg); if (!cond) fails++; };
const html = readFileSync(join(root, "index.html"), "utf8");
ok(html.includes('<link rel="canonical" href="https://emberhaven.dawnstudio.app/"'), "canonical is https://emberhaven.dawnstudio.app/");
const robots = readFileSync(join(root, "robots.txt"), "utf8");
ok(/^User-agent: \*$/m.test(robots) && /^Allow: \/$/m.test(robots), "robots allows crawling");
ok(robots.includes("Sitemap: https://emberhaven.dawnstudio.app/sitemap.xml"), "robots lists sitemap");
const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
ok(sitemap.includes("<loc>https://emberhaven.dawnstudio.app/</loc>"), "sitemap lists canonical URL");
ok(!/<meta\b[^>]*name="robots"[^>]*noindex/i.test(html), "the game page is not marked noindex");

const meta = (key) => (html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`)) || [])[1];
for (const key of ["description", "og:description", "twitter:description"]) ok((meta(key) || "").length > 20, `${key} is there`);
ok(meta("og:url") === "https://emberhaven.dawnstudio.app/" && meta("twitter:card") === "summary_large_image", "share card: url and type");
const png = readFileSync(join(root, "og.png")), size = [png.readUInt32BE(16), png.readUInt32BE(20)].join("x");
ok(["og:image", "twitter:image"].every((k) => meta(k) === "https://emberhaven.dawnstudio.app/og.png") && png.toString("latin1", 1, 4) === "PNG" && size === `${meta("og:image:width")}x${meta("og:image:height")}`, `share picture is og.png at the size the page states (${size})`);

const app = JSON.parse(readFileSync(join(root, "manifest.webmanifest"), "utf8"));
ok(app.start_url === "/" && app.scope === "/" && app.display === "standalone" && !!app.short_name, "installs as an app that opens the game");

const lost = readFileSync(join(root, "404.html"), "utf8");
ok(/<meta name="robots" content="noindex">/.test(lost), "404 page is noindex");
ok(/<a href="\/">[^<]*Emberhaven/.test(lost), "404 page leads back to the game without any script");
if (fails) { console.error(`indexing gate: ${fails} failure(s)`); process.exit(1); }
console.log("indexing gate: all checks passed");
