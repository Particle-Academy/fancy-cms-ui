// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyDoc, type Node, type PageDoc } from "../src/document/types";
import { reduce } from "../src/document/reduce";
import { BASE_CSS, emitDocCss } from "../src/render/css";
import { INFOGRAPHIC_CSS } from "../src/render/infographics";
import { INPUT_CSS } from "../src/render/inputs";
import { CmsPage } from "../src/react/CmsPage";

/*
 * The base stylesheet's fixed colours are `--cms-page_*` variables whose
 * fallback is the colour they replaced. The fixture is byte-identical in
 * particle-academy/fancy-cms, whose suite makes the same checks.
 */
interface Variable { name: string; fallback: string; selector: string; property: string }
const fixturePath = resolve(__dirname, "fixtures/page-style-variables.json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as {
  literalBaseCssSha256: string;
  variables: Variable[];
  collidingTheme: Record<string, unknown>;
};

/** What the page-style variables compute to when only `set` is set. */
const computed = (css: string, set: Record<string, string> = {}): string =>
  css.replace(/var\((--cms-page_[a-z-]+), (#[0-9a-f]+)\)/g, (_, name: string, fallback: string) => set[name] ?? fallback);

function ruleOf(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {\n`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("\n}", start));
}

const mk = (id: string, type: string, props: Node["props"] = {}): Node => ({ id, type, parent: null, order: id, props, style: { base: {} } });
const page = (): PageDoc =>
  [
    // No href: jsdom ranks its own link colour above any :where() rule.
    mk("b", "button", { label: "Go" }),
    ...["info", "success", "warning", "danger"].map((variant) => mk(`c-${variant}`, "callout", { content: "Note", variant })),
    mk("d", "divider"),
    mk("k", "code", { content: "x = 1" }),
  ].reduce((d, node) => reduce(d, { t: "insert_node", node }), emptyDoc("p"));

/**
 * Paint the page in the DOM and read one element's computed style. jsdom does
 * the cascade but does not substitute var(), so `computed` does that part.
 */
function paint(set: Record<string, string> = {}): (selector: string) => CSSStyleDeclaration {
  document.head.innerHTML = `<style>${computed(emitDocCss(page()), set)}</style>`;
  document.body.innerHTML = renderToStaticMarkup(<CmsPage doc={page()} includeStyles={false} />);
  return (selector) => getComputedStyle(document.querySelector(selector)!);
}

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("page-style variables", () => {
  it("compute to exactly the previous stylesheet when none is set", () => {
    expect(BASE_CSS).toContain("var(--cms-page_");
    expect(createHash("sha256").update(computed(BASE_CSS)).digest("hex")).toBe(fixture.literalBaseCssSha256);
  });

  it("are exactly the ones in the shared fixture", () => {
    const used = [...BASE_CSS.matchAll(/var\((--cms-page_[^,)]+)/g)].map((m) => m[1]).sort();
    expect(used).toEqual(fixture.variables.map((v) => v.name).sort());
  });

  it.each(fixture.variables)("$name changes its own declaration and nothing else", ({ name, fallback, selector, property }) => {
    const before = computed(BASE_CSS);
    const after = computed(BASE_CSS, { [name]: "rebeccapurple" });
    const declaration = ruleOf(before, selector).split("\n").find((l) => l.startsWith(`  ${property}: `))!;
    expect(declaration).toContain(fallback);
    const changed = declaration.replace(fallback, "rebeccapurple");
    expect(ruleOf(after, selector)).toContain(changed);
    const a = before.split("\n");
    const b = after.split("\n");
    expect(b).toHaveLength(a.length);
    expect(b.filter((line, i) => line !== a[i])).toEqual([changed]);
  });

  it("leaves no colour in any page stylesheet outside a var() fallback", () => {
    for (const css of [BASE_CSS, INFOGRAPHIC_CSS, INPUT_CSS]) {
      expect(css.replace(/var\(--cms-[a-z0-9_-]+, #[0-9a-f]{3,8}\)/g, "")).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\(/i);
    }
  });

  it("cannot be set by a document's theme, so no existing theme key recolours a page", () => {
    const css = emitDocCss({ ...page(), theme: fixture.collidingTheme } as unknown as PageDoc);
    const root = ruleOf(css, ":root");
    expect(root).toContain("--cms-callout-info: red;");
    expect(root).not.toContain("_");
    for (const { name } of fixture.variables) expect(root).not.toContain(`${name}:`);
  });

  it("paints the previous colours in the DOM when none is set", () => {
    const callouts = { info: ["rgb(59, 130, 246)", "rgba(59, 130, 246, 0.08)"], success: ["rgb(16, 185, 129)", "rgba(16, 185, 129, 0.08)"], warning: ["rgb(245, 158, 11)", "rgba(245, 158, 11, 0.08)"], danger: ["rgb(239, 68, 68)", "rgba(239, 68, 68, 0.08)"] };
    const style = paint();
    expect(style("[data-cms-button]").color).toBe("rgb(255, 255, 255)");
    expect(style("pre").color).toBe("rgb(226, 232, 240)");
    expect(style("pre").backgroundColor).toBe("rgb(11, 18, 32)");
    expect(style("hr").borderTopColor).toBe("rgb(226, 232, 240)");
    for (const [tone, [edge, fill]] of Object.entries(callouts)) {
      expect(style(`[data-cms-callout="${tone}"]`).borderLeftColor).toBe(edge);
      expect(style(`[data-cms-callout="${tone}"]`).backgroundColor).toBe(fill);
    }
  });

  it("paints the set colours in the DOM", () => {
    const style = paint(Object.fromEntries(fixture.variables.map((v) => [v.name, "rgb(1, 2, 3)"])));
    expect(style("[data-cms-button]").color).toBe("rgb(1, 2, 3)");
    expect(style("pre").color).toBe("rgb(1, 2, 3)");
    expect(style("pre").backgroundColor).toBe("rgb(1, 2, 3)");
    expect(style("hr").borderTopColor).toBe("rgb(1, 2, 3)");
    for (const tone of ["info", "success", "warning", "danger"]) {
      expect(style(`[data-cms-callout="${tone}"]`).borderLeftColor).toBe("rgb(1, 2, 3)");
      expect(style(`[data-cms-callout="${tone}"]`).backgroundColor).toBe("rgb(1, 2, 3)");
    }
  });

  const theirs = resolve(__dirname, "../../fancy-cms/tests/fixtures/page-style-variables.json");
  it.runIf(existsSync(theirs))("share one fixture with the PHP twin", () => {
    expect(readFileSync(theirs, "utf8")).toBe(readFileSync(fixturePath, "utf8"));
  });
});
