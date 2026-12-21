// strip types from core/*.ts into web/core/*.js so the static site
// serves with no build step. run after editing core: node tools/build-web.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(join(root, "web", "core"), { recursive: true });
for (const file of readdirSync(join(root, "core"))) {
  if (!file.endsWith(".ts")) continue;
  const src = readFileSync(join(root, "core", file), "utf8");
  const js = stripTypeScriptTypes(src)
    .replaceAll('.ts"', '.js"')
    .replaceAll(".ts'", ".js'");
  const banner = `// generated from core/${file} by tools/build-web.mjs — do not edit\n`;
  writeFileSync(join(root, "web", "core", file.replace(/\.ts$/, ".js")), banner + js);
  console.log(`web/core/${file.replace(/\.ts$/, ".js")}`);
}
