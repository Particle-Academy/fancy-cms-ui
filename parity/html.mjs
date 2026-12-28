/**
 * Dual-renderer HTML parity harness (0.9.0): the markup half of the
 * acceptance gate, beside `run.mjs` for CSS.
 *
 * Renders each canonical document (`parity/canonical*.json`) through BOTH
 * engines with styles excluded:
 *   - JS:  renderToStaticMarkup(<CmsPage doc includeStyles={false} />) from ../dist
 *   - PHP: particle-academy/fancy-cms bin/render-html.php (PageRenderer html)
 * and asserts byte-identical output. A server-rendered page and a
 * browser-rendered page must be the same page.
 *
 *   npm run build && node parity/html.mjs
 */
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CmsPage } from "../dist/react.js";
import icons from "../icons/all.js";
import { iconNames, emptyDoc } from "../dist/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const phpBin = resolve(here, "../../fancy-cms/bin/render-html.php");
const assetPath = resolve(here, "image-assets.json");
const assets = JSON.parse(readFileSync(assetPath, "utf8"));
const imageResolver = handle => assets[handle] ?? null;
const files = readdirSync(here).filter((f) => /^canonical.*\.json$/.test(f)).sort();
const scratch = mkdtempSync(resolve(tmpdir(), "fancy-cms-icons-html-"));
const fullPath = resolve(scratch, "all-names.json");
const fullDoc = emptyDoc("all-lucide-names");
for (const [index, name] of iconNames().entries()) {
  const id = `icon-${index}`;
  fullDoc.nodes[id] = { id, type: "icon", parent: null, order: name, props: { name, decorative: index % 2 === 0, label: `${name} <label> & \"quoted\"` }, style: { base: {} } };
}
writeFileSync(fullPath, JSON.stringify(fullDoc));
const cases = [...files.flatMap(file => ["viewport", "container"].map(breakpoints => ({ file: `${file} (${breakpoints})`, docPath: resolve(here, file), breakpoints }))), { file: "all 1803 Lucide names/aliases", docPath: fullPath }];

let failed = 0;
const emptyPath = resolve(scratch, "empty.json");
writeFileSync(emptyPath, "{}");
for (const { file, docPath, breakpoints = "viewport" } of cases) {
  const doc = JSON.parse(readFileSync(docPath, "utf8"));
  const jsHtml = renderToStaticMarkup(createElement(CmsPage, { doc, icons, imageResolver, breakpoints, includeStyles: false }));
  let phpHtml;
  try {
    // No shell: a fixture's filename must never be read as shell text.
    phpHtml = execFileSync(process.env.FANCY_CMS_PHP || "php", [phpBin, docPath, assetPath, emptyPath, emptyPath, breakpoints], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  } catch (e) {
    failed++;
    console.log(`HTML PARITY FAIL  ${file}: the PHP renderer could not run (${e.message.split("\n")[0]})`);
    continue;
  }

  if (/canonical-csp-icons|all 1803 Lucide/.test(file) && (/\sstyle\s*=/i.test(jsHtml) || /\sstyle\s*=/i.test(phpHtml))) {
    failed++;
    console.log(`HTML PARITY FAIL  ${file}: native icons emitted an inline style attribute.`);
    continue;
  }

  if (jsHtml === phpHtml) {
    console.log(`HTML PARITY PASS  ${file}: byte-identical markup (${jsHtml.length} bytes).`);
    continue;
  }

  failed++;
  let i = 0;
  while (i < jsHtml.length && jsHtml[i] === phpHtml[i]) i++;
  console.log(`HTML PARITY FAIL  ${file}: first difference at byte ${i}.`);
  console.log(`  JS:  ${JSON.stringify(jsHtml.slice(Math.max(0, i - 60), i + 80))}`);
  console.log(`  PHP: ${JSON.stringify(phpHtml.slice(Math.max(0, i - 60), i + 80))}`);
}

// The infographic spec WITH its data contexts: the canonical documents above
// render against no data, so bound values would only ever exercise the empty
// state. Each fixture case goes through both engines with its own data.
// date-columns.json carries the page language of each case too.
const spec = { cases: ["infographics", "date-columns"].flatMap((name) => JSON.parse(readFileSync(resolve(here, `../tests/fixtures/${name}.json`), "utf8")).cases) };
const caseDoc = resolve(scratch, "case-doc.json");
const caseData = resolve(scratch, "case-data.json");
let dataFailed = 0;
for (const c of spec.cases) {
  const empty = emptyDoc("infographic-case");
  const doc = { ...empty, meta: { ...empty.meta, ...c.meta }, nodes: Object.fromEntries(c.nodes.map((n) => [n.id, n])) };
  writeFileSync(caseDoc, JSON.stringify(doc));
  writeFileSync(caseData, JSON.stringify(c.data));
  const jsHtml = renderToStaticMarkup(createElement(CmsPage, { doc, data: c.data, includeStyles: false }));
  let phpHtml;
  try {
    phpHtml = execFileSync(process.env.FANCY_CMS_PHP || "php", [phpBin, caseDoc, assetPath, caseData], { encoding: "utf8" });
  } catch (e) {
    dataFailed++;
    console.log(`HTML PARITY FAIL  infographic "${c.name}": the PHP renderer could not run (${e.message.split("\n")[0]})`);
    continue;
  }
  if (jsHtml === phpHtml && jsHtml === c.html) continue;
  dataFailed++;
  console.log(`HTML PARITY FAIL  infographic "${c.name}"`);
  console.log(`  JS:   ${JSON.stringify(jsHtml)}`);
  console.log(`  PHP:  ${JSON.stringify(phpHtml)}`);
  console.log(`  SPEC: ${JSON.stringify(c.html)}`);
}
console.log(`${spec.cases.length - dataFailed} of ${spec.cases.length} infographic cases in HTML parity with their data.`);
failed += dataFailed;

// Page inputs, each case with its data AND its input values (render-html.php's 4th argument).
const inputSpec = JSON.parse(readFileSync(resolve(here, "../tests/fixtures/inputs.json"), "utf8"));
const caseInputs = resolve(scratch, "case-inputs.json");
let inputFailed = 0;
for (const c of inputSpec.cases) {
  const doc = { ...emptyDoc("input-case"), nodes: Object.fromEntries(c.nodes.map((n) => [n.id, n])) };
  writeFileSync(caseDoc, JSON.stringify(doc));
  writeFileSync(caseData, JSON.stringify(c.data));
  writeFileSync(caseInputs, JSON.stringify(c.inputs));
  const jsHtml = renderToStaticMarkup(createElement(CmsPage, { doc, data: c.data, inputs: c.inputs, includeStyles: false }));
  let phpHtml;
  try {
    phpHtml = execFileSync(process.env.FANCY_CMS_PHP || "php", [phpBin, caseDoc, assetPath, caseData, caseInputs], { encoding: "utf8" });
  } catch (e) {
    inputFailed++;
    console.log(`HTML PARITY FAIL  input "${c.name}": the PHP renderer could not run (${e.message.split("\n")[0]})`);
    continue;
  }
  if (jsHtml === phpHtml && jsHtml === c.html) continue;
  inputFailed++;
  console.log(`HTML PARITY FAIL  input "${c.name}"`);
  console.log(`  JS:   ${JSON.stringify(jsHtml)}`);
  console.log(`  PHP:  ${JSON.stringify(phpHtml)}`);
  console.log(`  SPEC: ${JSON.stringify(c.html)}`);
}
console.log(`${inputSpec.cases.length - inputFailed} of ${inputSpec.cases.length} input cases in HTML parity with their data and values.`);
failed += inputFailed;
unlinkSync(emptyPath);
unlinkSync(caseInputs);
unlinkSync(caseDoc);
unlinkSync(caseData);

unlinkSync(fullPath);
rmdirSync(scratch);
console.log(`\n${cases.length - failed} of ${cases.length} canonical renders in HTML parity.`);
process.exit(failed ? 1 : 0);
