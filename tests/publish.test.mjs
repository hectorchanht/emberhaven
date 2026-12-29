// Publish gate: functions/_middleware.js is default-deny. Cloudflare Pages uploads the whole repo, so this
// function is all that keeps repo-only files (tests, README, this function) off the public site.
// Runs the real function with a stand-in for Pages' next() and ASSETS. No deps: node tests/publish.test.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok   " : "FAIL ") + msg); if (!cond) fails++; };

// Pages bundles the bare JSON imports; node wants an import attribute, so the JSON is inlined here.
let inlined = 0;
const src = readFileSync(join(root, "functions/_middleware.js"), "utf8")
  .replace(/^import (\w+) from '\.\.\/([\w.-]+\.json)';$/gm, (_, name, file) => { inlined++; return `const ${name} = ${readFileSync(join(root, file), "utf8")};`; });
ok(inlined === 2, `both JSON imports inlined (got ${inlined})`);
const { isPublic, onRequest } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));

const ask = async (path, method = "GET") => {
  let passed = false, asset = null;
  const res = await onRequest({
    request: new Request("https://emberhaven.dawnstudio.app" + path, { method }),
    env: { ASSETS: { fetch: async (u) => { asset = new URL(u).pathname; return new Response("not-found page"); } } },
    next: async () => { passed = true; return new Response("file"); },
  });
  return { passed, asset, status: res.status, body: await res.text(), headers: res.headers };
};

const routes = JSON.parse(readFileSync(join(root, "_routes.json"), "utf8"));
for (const p of routes.exclude) ok((await ask(p)).passed, `published: ${p}`);
for (const p of ["/index.html", "/404.html", "/?utm_source=x"]) ok((await ask(p)).passed, `published spelling: ${p}`);

// every tracked file that is not on the allowlist, plus paths that must never open
const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).trim().split("\n").map((f) => "/" + f);
const siteFiles = new Set([...routes.exclude, "/index.html", "/404.html"]);
const repoOnly = tracked.filter((p) => !siteFiles.has(p));
ok(repoOnly.length > 5, `repo-only files found to test (${repoOnly.length})`);
const leaked = [];
for (const p of [...repoOnly, "/.git/config", "/.env", "/tests/", "/favicon.ico/x", "/INDEX.HTML", "/logo.png.bak"]) {
  const r = await ask(p);
  if (r.passed || r.status !== 404) leaked.push(p);
}
ok(leaked.length === 0, "every repo-only path answers 404" + (leaked.length ? ": " + leaked.join(", ") : ""));

const miss = await ask("/README.md");
ok(miss.asset === "/404" && miss.body === "not-found page", "a blocked path shows the site's own 404 page");
ok(miss.headers.get("cache-control") === "no-store" && miss.headers.get("x-content-type-options") === "nosniff", "the 404 is not cached and not sniffed");
const head = await ask("/README.md", "HEAD");
ok(head.status === 404 && head.body === "", "HEAD on a blocked path: 404 with no body");
ok(!isPublic("/README.md") && isPublic("/"), "isPublic: README no, home yes");
if (fails) { console.error(`publish gate: ${fails} failure(s)`); process.exit(1); }
console.log("publish gate: all checks passed");
