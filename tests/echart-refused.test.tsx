// @vitest-environment jsdom
/** What a page says when an echart node's option is refused (src/react/echart.tsx). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StrictMode, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { CmsPage } from "../src/react/CmsPage";
import type { PageDoc } from "../src/document/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REFUSED = "data-cms-echart-refused";

function doc(id: string, option: unknown, props: Record<string, unknown> = { title: "T", summary: "S" }): PageDoc {
  return {
    id: "p", seq: 0, meta: { title: "P", slug: "/", scrollMode: "smooth" }, theme: { name: "default" }, breakpoints: ["base", "md", "lg"],
    nodes: { [id]: { id, type: "echart", parent: null, order: "a0", props: { ...props, ...(option === undefined ? {} : { option }) }, style: { base: {} } } },
  } as unknown as PageDoc;
}
const bound = { dataset: { source: { $bind: "rows" } }, series: [{ type: "bar" }] };

let host: HTMLElement;
let root: Root;
let warn: ReturnType<typeof vi.spyOn>;
const page = (d: PageDoc, data: Record<string, unknown> = {}) => <CmsPage doc={d} data={data} includeStyles={false} />;
const render = (d: PageDoc, data?: Record<string, unknown>) => act(async () => root.render(page(d, data)));
const figure = () => host.querySelector("figure")!;
const warnings = () => warn.mock.calls.map((c: unknown[]) => String(c[0])).filter((m: string) => m.includes("echart node"));

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("a refused echart option", () => {
  it("marks the figure with the first refused path and warns once, without the row's value", async () => {
    const d = doc("sales", bound);
    const rows = [{ bucket: "ok" }, { bucket: "<b>secret</b>", other: "<i>" }];
    await render(d, { rows });
    await render(d, { rows: structuredClone(rows) });
    expect(figure().getAttribute(REFUSED)).toBe("$.dataset.source[1].bucket");
    expect(warnings()).toEqual(['[fancy-cms] The echart node "sales" is not drawn: its option is refused at $.dataset.source[1].bucket.']);
    expect(host.innerHTML + warnings().join()).not.toContain("secret");
  });

  it("warns once in strict mode too", async () => {
    await act(async () => root.render(<StrictMode>{page(doc("strict", { toolbox: {} }))}</StrictMode>));
    expect(figure().getAttribute(REFUSED)).toBe("$.toolbox");
    expect(warnings()).toHaveLength(1);
  });

  it("marks the figure in production, and does not warn", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await render(doc("prod", { toolbox: {} }));
    expect(figure().getAttribute(REFUSED)).toBe("$.toolbox");
    expect(warnings()).toEqual([]);
  });

  it("marks a figure that has neither title nor summary", async () => {
    await render(doc("bare", { toolbox: {} }, {}));
    expect(figure().getAttribute(REFUSED)).toBe("$.toolbox");
  });

  it("follows the data: drawn, then refused and taken down, then drawn again", async () => {
    const d = doc("live", bound);
    const canvas = () => host.querySelector("[data-cms-echart-canvas]");
    await render(d, { rows: [{ target: 1 }] });
    // The canvas is a dynamic import.
    for (let i = 0; i < 100 && canvas() === null; i++) await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(canvas()).not.toBeNull();
    expect(figure().hasAttribute(REFUSED)).toBe(false);
    await render(d, { rows: [{ target: "<b>" }] });
    expect(canvas()).toBeNull();
    expect(figure().getAttribute(REFUSED)).toBe("$.dataset.source[0].target");
    await render(d, { rows: [{ target: 2 }] });
    expect(canvas()).not.toBeNull();
    expect(figure().hasAttribute(REFUSED)).toBe(false);
  });

  it("says nothing for an option that is not set yet", async () => {
    await render(doc("unset", undefined));
    await render(doc("unset", { $bind: "later" }));
    expect(figure().hasAttribute(REFUSED)).toBe(false);
    expect(warnings()).toEqual([]);
  });

  it("leaves the server's markup alone", () => {
    expect(renderToStaticMarkup(page(doc("ssr", { toolbox: {} })))).toBe('<figure data-cms="ssr" data-cms-island="echart" data-cms-echart=""><figcaption>T</figcaption><p data-cms-echart-summary="">S</p></figure>');
  });
});
