// site smoke test (casu doctor missing-tests batch, 2026-12-21):
// the entry page exists with its real title, and every json
// declaration beside it parses. run: node --test tests/site-smoke.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "index.html"), "utf8");

test("index.html carries the site title", () => {
  assert.ok(html.includes("<title>"), "no <title>");
  assert.ok(html.toLowerCase().includes("rd-2000 image player"), "title drifted");
});
test("json declarations parse", () => {
  for (const f of readdirSync(root).filter((f) => f.endsWith(".json") || f.endsWith(".webmanifest"))) {
    JSON.parse(readFileSync(join(root, f), "utf8"));
  }
});
test("readme + index present for agents", () => {
  assert.ok(existsSync(join(root, "README.md")), "no README.md");
});
