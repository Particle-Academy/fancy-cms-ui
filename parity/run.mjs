/**
 * Dual-emitter CSS parity harness — the acceptance gate for every emitter change.
 *
 * Emits CSS for each canonical Stages document (`parity/canonical*.json`)
 * through BOTH engines:
 *   - JS:  emitDocCss from @particle-academy/fancy-cms-ui (../dist)
 *   - PHP: particle-academy/fancy-cms bin/emit-css.php (the published renderer)
 * and asserts byte-identical output for every one. Same discipline as the
 * dark-slide / holy-sheet PHP≡Node harness.
 *
 *   npm run build && node parity/run.mjs
 *
 * `canonical-doc-0.8.json` carries the 0.8 style properties AND values that
 * must be dropped (a token or colour trying to close its rule, an unknown
 * keyword), so the two engines are compared on what they refuse, not only on
 * what they emit.
 */
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {createHash} from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { emitDocCss } from "../dist/index.js";
import {fontParity} from "./fonts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const phpBin = resolve(here, "../../fancy-cms/bin/emit-css.php");
const files = readdirSync(here).filter((f) => /^canonical.*\.json$/.test(f)).sort();
// Frozen before structured fonts were introduced. Both twins changing together
// must not silently alter an existing string-font document's stylesheet.
const legacy=JSON.parse(readFileSync(resolve(here,"legacy-css-sha256.json"),"utf8"));
// The base stylesheet's literal colours have since become `var(--cms-page_*, <literal>)`.
// The hashes stay as frozen: putting exactly those literals back must still give
// the old bytes, which also proves no document changed colour.
const pageStyles=JSON.parse(readFileSync(resolve(here,"../tests/fixtures/page-style-variables.json"),"utf8")).variables;
const withLiterals=(css)=>pageStyles.reduce((out,v)=>out.replaceAll(`var(${v.name}, ${v.fallback})`,v.fallback),css);
for(const file of Object.keys(legacy))if(!files.includes(file))throw new Error(`Missing legacy fixture: ${file}`);

let failed = 0;
// Every document in both breakpoint modes; the frozen hashes are the default mode's.
for (const [file, breakpoints] of files.flatMap((f) => [[f, "viewport"], [f, "container"]])) {
  const docPath = resolve(here, file);
  const jsCss = emitDocCss(JSON.parse(readFileSync(docPath, "utf8")), { breakpoints });
  if(breakpoints==="viewport"&&legacy[file]&&createHash("sha256").update(withLiterals(jsCss)).digest("hex")!==legacy[file])throw new Error(`Legacy CSS bytes changed: ${file}`);
  // No shell: a fixture's filename must never be read as shell text.
  const phpCss = execFileSync(process.env.FANCY_CMS_PHP || "php", [phpBin, docPath, breakpoints], { encoding: "utf8" });

  if (jsCss === phpCss) {
    console.log(`PARITY PASS  ${file} (${breakpoints}): byte-identical CSS (${jsCss.length} bytes).`);
    continue;
  }

  failed++;
  console.log(`PARITY FAIL  ${file} (${breakpoints}): outputs differ.`);
  const a = jsCss.split("\n");
  const b = phpCss.split("\n");
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      console.log(`  first diff at line ${i + 1}:`);
      console.log(`    JS:  ${JSON.stringify(a[i])}`);
      console.log(`    PHP: ${JSON.stringify(b[i])}`);
      break;
    }
  }
  console.log("\n--- JS ---\n" + jsCss);
  console.log("--- PHP ---\n" + phpCss);
}

console.log(`\n${files.length * 2 - failed} of ${files.length * 2} canonical stylesheets in parity (${files.length} documents, both breakpoint modes).`);
fontParity(phpBin);
process.exit(failed ? 1 : 0);
