// @vitest-environment jsdom
/**
 * The `breakpoints` option: md and lg follow the window (default) or the page's
 * own container. `tests/fixtures/breakpoints.json` is byte-identical in
 * particle-academy/fancy-cms, whose suite makes the same checks.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, type ReactElement } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { CmsPage } from "../src/react/CmsPage";
import { CmsRegion } from "../src/react/CmsRegion";
import { cmsHeadStyle } from "../src/react/headStyles";
import { Canvas } from "../src/editor/Canvas";
import { Editor } from "../src/editor/Editor";
import { EditablePage } from "../src/editor/EditablePage";
import { BASE_CSS, emitDocCss, PAGE_CONTAINER_CSS, type BreakpointMode } from "../src/render/css";
import { INFOGRAPHIC_CSS, NOWRAP_CSS } from "../src/render/infographics";
import { INPUT_CSS } from "../src/render/inputs";
import { cmsStyleTag, cmsStyleText } from "../src/render/style-tag";
import { emptyDoc, type PageDoc } from "../src/document/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Half {
  rules: string;
  html: string;
}
const fixturePath = resolve(__dirname, "fixtures/breakpoints.json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as { containerCss: string; doc: PageDoc; viewport: Half; container: Half };
const { doc } = fixture;
const viewportCss = `${BASE_CSS}\n\n${INFOGRAPHIC_CSS}\n\n${fixture.viewport.rules}`;
const containerCss = `${BASE_CSS}\n\n${fixture.containerCss}\n\n${INFOGRAPHIC_CSS}\n\n${fixture.container.rules}`;

const roots: Root[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) act(() => r.unmount());
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});
function mount(el: ReactElement): HTMLElement {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(el));
  return host;
}
const pageCss = () => Array.from(document.head.querySelectorAll("style[data-cms-styles]")).map((s) => s.textContent);

describe("viewport, the default", () => {
  it.each([undefined, "viewport"] as const)("prints exactly what it printed before the option existed (%s)", (breakpoints) => {
    expect(emitDocCss(doc, { breakpoints })).toBe(viewportCss);
    expect(renderToStaticMarkup(<CmsPage doc={doc} breakpoints={breakpoints} includeStyles={false} />)).toBe(fixture.viewport.html);
  });
});

describe("container", () => {
  it("writes the same rules against the page's container", () => {
    expect(PAGE_CONTAINER_CSS).toBe(fixture.containerCss);
    expect(emitDocCss(doc, { breakpoints: "container" })).toBe(containerCss);
  });

  it("wraps the page in one element", () => {
    expect(renderToStaticMarkup(<CmsPage doc={doc} breakpoints="container" includeStyles={false} />)).toBe(fixture.container.html);
  });

  it("leaves no window-width rule in any page stylesheet; print stays print", () => {
    const css = emitDocCss(doc, { breakpoints: "container" });
    expect(css.match(/@media[^{]*/g)).toEqual(["@media print "]);
    for (const shared of [BASE_CSS, PAGE_CONTAINER_CSS, INFOGRAPHIC_CSS, NOWRAP_CSS, INPUT_CSS]) expect(shared.replaceAll("@media print", "")).not.toMatch(/@media|@container/);
  });

  it("wraps an empty page too, and sends it no stylesheet", () => {
    expect(renderToStaticMarkup(<CmsPage doc={emptyDoc("e")} breakpoints="container" />)).toBe('<div data-cms-page=""></div>');
    expect(emitDocCss(emptyDoc("e"), { breakpoints: "container" })).toBe("");
  });

  it("wraps a region, whose CSS is the document's", () => {
    const html = renderToStaticMarkup(<CmsRegion doc={doc} root="free" breakpoints="container" includeStyles={false} />);
    expect(html).toBe('<div data-cms-page=""><div data-cms="free"><p data-cms="pin">Pinned</p></div></div>');
    mount(<CmsRegion doc={doc} root="free" breakpoints="container" />);
    expect(pageCss()).toEqual([containerCss]);
  });

  it("reaches every head function", () => {
    const options = { breakpoints: "container" as const };
    expect(cmsStyleText(doc, options)).toBe(containerCss);
    expect(cmsStyleTag(doc, options)).toBe(`<style data-cms-styles="panel">${containerCss}</style>`);
    expect(renderToString(cmsHeadStyle(doc, options))).toBe(cmsStyleTag(doc, options));
  });

  it("hydrates the server's markup without a mismatch, and reuses its stylesheet", () => {
    const el = <CmsPage doc={doc} breakpoints="container" />;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    document.head.innerHTML = cmsStyleTag(doc, { breakpoints: "container" });
    const host = document.body.appendChild(document.createElement("div"));
    // The bytes PageRenderer::render returns, less the preload hint a browser moves to the head.
    host.innerHTML = fixture.container.html.slice(fixture.container.html.indexOf("<div data-cms-page"));
    const page = host.firstElementChild;
    const recovered: unknown[] = [];
    act(() => {
      roots.push(hydrateRoot(host, el, { onRecoverableError: (e) => recovered.push(e) }));
    });
    expect(recovered).toEqual([]);
    expect(errors.mock.calls).toEqual([]);
    expect(host.firstElementChild).toBe(page);
    expect(pageCss()).toEqual([containerCss]);
    errors.mockRestore();
  });

  it("is what every editor surface previews when asked", () => {
    const noop = () => {};
    const surfaces = (breakpoints?: BreakpointMode) => [
      <Canvas doc={doc} selection={null} onSelect={noop} apply={noop} breakpoints={breakpoints} />,
      <Editor defaultValue={doc} breakpoints={breakpoints} />,
      <EditablePage doc={doc} breakpoints={breakpoints} />,
    ];
    for (const el of surfaces("container")) {
      const host = mount(el);
      expect(host.querySelectorAll("[data-cms-page]")).toHaveLength(1);
      expect(host.querySelector("[data-cms-page] > [data-cms='cards']")).not.toBeNull();
      expect(pageCss()).toEqual([containerCss]);
      act(() => roots.pop()!.unmount());
    }
    for (const el of surfaces()) {
      expect(mount(el).querySelector("[data-cms-page]")).toBeNull();
      expect(pageCss()).toEqual([viewportCss]);
      act(() => roots.pop()!.unmount());
    }
  });
});

it("refuses a mode it does not know, with or without the stylesheet", () => {
  const breakpoints = "panel" as BreakpointMode;
  expect(() => emitDocCss(doc, { breakpoints })).toThrow('breakpoints must be "viewport" or "container"');
  expect(() => renderToStaticMarkup(<CmsPage doc={doc} breakpoints={breakpoints} includeStyles={false} />)).toThrow('breakpoints must be "viewport" or "container"');
});

it("is never read from the document", () => {
  const stored = { ...doc, breakpointMode: "container", meta: { ...doc.meta, breakpoints: "container" } } as PageDoc;
  expect(emitDocCss(stored)).toBe(viewportCss);
});

const theirs = resolve(__dirname, "../../fancy-cms/tests/fixtures/breakpoints.json");
it.runIf(existsSync(theirs))("the shared spec matches the PHP copy", () => {
  expect(readFileSync(theirs, "utf8")).toBe(readFileSync(fixturePath, "utf8"));
});
