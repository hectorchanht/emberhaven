// Helper, not a test: the repo's own files and the counter of the suites that need no browser.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const at = (file) => join(root, file);
export const read = (file) => readFileSync(at(file), "utf8");
let fails = 0;
export const ok = (cond, msg) => { console.log((cond ? "ok   " : "FAIL ") + msg); if (!cond) fails++; };
/** Last line of a suite: exit 1 when a check failed. */
export function finish(gate) {
  if (fails) { console.error(`${gate} gate: ${fails} failure(s)`); process.exit(1); }
  console.log(`${gate} gate: all checks passed`);
}
