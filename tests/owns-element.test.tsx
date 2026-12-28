// @vitest-environment jsdom
import { act, lazy, StrictMode, Suspense, useId, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Node, PageDoc } from "../src/document/types";
import { CmsPage, defaultRegistry, ownsElement, type ElementRegistry, type OwnedElement } from "../src/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const node = (id: string, type: string, props: Node["props"], extra: Partial<Node> = {}): Node => ({ id, type, parent: null, order: id, props, style: { base: {} }, ...extra });
const doc = (...nodes: Node[]): PageDoc => ({ id: "p", seq: 0, meta: { title: "P", slug: "/", scrollMode: "smooth" }, theme: { name: "default" }, breakpoints: ["base"], nodes: Object.fromEntries(nodes.map((n) => [n.id, n])) }) as PageDoc;
const page = (d: PageDoc, registry?: ElementRegistry, data?: Record<string, unknown>) => <CmsPage doc={d} registry={registry} data={data} includeStyles={false} />;
const html = (d: PageDoc, registry?: ElementRegistry, data?: Record<string, unknown>) => renderToStaticMarkup(page(d, registry, data));
const parse = (markup: string) => {
  const host = document.createElement("div");
  host.innerHTML = markup;
  return host;
};

const own = ownsElement(({ element, node: n, text }) => {
  const Tag = element.tag as "a";
  return <Tag {...element.props}>{text(n.props.label) || text(n.props.content)}</Tag>;
});
const owned: ElementRegistry = { ...defaultRegistry, button: own, link: own };

let container: HTMLElement;
let root: Root | undefined;
let warn: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  container = document.body.appendChild(document.createElement("div"));
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
const mount = (ui: ReactElement) => act(() => {
  root = createRoot(container);
  root.render(ui);
});
const later = () => act(() => { vi.advanceTimersByTime(5000); });
const warnings = () => warn.mock.calls.map((call: unknown[]) => String(call[0]));

describe("ownsElement", () => {
  it.each([["button", { label: "Go" }], ["link", { content: "Go" }]])("draws a %s as one link with its handle, class, anchor and checked href", (type, label) => {
    const host = parse(html(doc(node("b", type, { ...label, href: "https://example.com/x", anchor: "go" }, { className: "wide" })), owned));
    const links = host.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(host.children).toHaveLength(1);
    expect(host.firstElementChild).toBe(links[0]);
    expect(links[0]!.getAttribute("data-cms")).toBe("b");
    expect(links[0]!.className).toBe("wide");
    expect(links[0]!.id).toBe("go");
    expect(links[0]!.getAttribute("href")).toBe("https://example.com/x");
    expect(links[0]!.getAttribute("rel")).toBe("noopener noreferrer");
    expect(links[0]!.textContent).toBe("Go");
  });

  it("gives no href for a refused link and says that it was refused", () => {
    const seen: OwnedElement[] = [];
    const registry = { ...defaultRegistry, button: ownsElement((ctx) => { seen.push(ctx.element); return own(ctx); }) };
    const markup = html(doc(node("b", "button", { label: "Go", href: "java\tscript:alert(1)" })), registry);
    expect(markup).toBe('<div data-cms="b" data-cms-button="primary">Go</div>');
    expect(seen[0]).toMatchObject({ tag: "div", hrefRefused: true });
    expect("href" in seen[0]!.props).toBe(false);

    for (const [props, refused] of [[{ label: "Go" }, false], [{ label: "Go", href: "  " }, false], [{ label: "Go", href: "/ok" }, false], [{ label: "Go", href: { $bind: "to" } }, true]] as const) {
      seen.length = 0;
      html(doc(node("b", "button", props as Node["props"])), registry, { to: "data:text/html,x" });
      expect(seen[0]!.hrefRefused, JSON.stringify(props)).toBe(refused);
    }
  });

  it("hands over exactly the attributes the page puts on its own element, for every native type", () => {
    const cases: Node[] = [
      node("n1", "button", { label: "Go", href: "/x", variant: "ghost" }, { className: "c" }),
      node("n2", "link", { content: "averyveryveryveryveryveryveryveryverylongtoken" }),
      node("n3", "heading", { content: "averyveryveryveryveryveryveryveryverylongtoken", level: 3, anchor: "top" }),
      node("n4", "frame", { decorative: true }),
      node("n5", "shape", { decorative: true }),
      node("n6", "section", { as: "nav" }),
      node("n7", "list", { items: ["averyveryveryveryveryveryveryveryverylongtoken"], ordered: true }),
      node("n8", "callout", { content: "x", variant: "danger" }),
      node("n9", "icon", { name: "nope", decorative: true }),
      node("n10", "kit:Unknown", {}, { island: true }),
      node("n11", "table", { caption: "T" }),
    ];
    for (const n of cases) {
      const plain = html(doc(n), { ...defaultRegistry, [n.type]: () => null });
      const marked = html(doc(n), { ...defaultRegistry, [n.type]: ownsElement(({ element }) => { const Tag = element.tag as "div"; return <Tag {...element.props} />; }) });
      expect(marked, n.type).toBe(plain);
    }
    expect(html(doc(cases[1]!))).toContain("data-cms-wrap");
    expect(html(doc(cases[3]!))).toContain("aria-hidden");
    expect(html(doc(cases[9]!))).toContain("data-cms-island");
  });

  it("leaves an unmarked renderer inside the page's element, as before", () => {
    const registry: ElementRegistry = { ...defaultRegistry, button: () => <b>mine</b> };
    expect(html(doc(node("b", "button", { label: "Go", href: "/x" })), registry)).toBe('<a data-cms="b" href="/x" data-cms-button="primary"><b>mine</b></a>');
  });

  it("hydrates without a mismatch, leaves no marker behind and keeps the DOM nodes", async () => {
    const ui = page(doc(node("b", "button", { label: "Go", href: "/x" }), node("t", "text", { content: "after" })), owned);
    container.innerHTML = renderToString(ui);
    const before = container.innerHTML;
    const link = container.querySelector("a");
    const recoverable = vi.fn();
    await act(async () => { root = hydrateRoot(container, ui, { onRecoverableError: recoverable }); });
    expect(recoverable).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(container.innerHTML).toBe(before);
    expect(container.querySelector("a")).toBe(link);
    expect(warnings()).toEqual([]);
  });
});

// Each test uses its own node type: a type is warned about once per page load.
describe("the development check on an owned renderer", () => {
  const custom = (type: string, render: Parameters<typeof ownsElement>[0], props: Node["props"] = {}) => mount(page(doc(node("x", type, props)), { ...defaultRegistry, [type]: ownsElement(render) }));

  it("warns once when no element carries the handle", () => {
    const registry = { ...defaultRegistry, "own-none": ownsElement(() => <i>lost</i>) };
    mount(page(doc(node("x", "own-none", {}), node("y", "own-none", {})), registry));
    expect(warnings()).toEqual([]);
    later();
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]).toMatch(/"own-none" has no element/);
    expect(container.innerHTML).toBe("<i>lost</i><i>lost</i>");
  });

  it("warns when more than one element carries it", () => {
    custom("own-two", ({ element }) => <div {...element.props}><span {...element.props} /></div>);
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]).toMatch(/"own-two" has 2 elements/);
  });

  it("finds the handle below the root, and does not warn for a repeated node", () => {
    const registry = { ...defaultRegistry, "own-rep": ownsElement(({ element }) => <span><b {...element.props} /></span>) };
    mount(page(doc(node("r", "repeater", { items: [1, 2, 3] }), node("x", "own-rep", {}, { parent: "r" })), registry));
    expect(container.querySelectorAll('[data-cms="x"]')).toHaveLength(3);
    expect(warnings()).toEqual([]);
  });

  it("warns when the drawn link is not the checked one, but accepts a router's base path", () => {
    const link = (href: string): Parameters<typeof ownsElement>[0] => ({ element }) => <a {...element.props} href={href}>x</a>;
    const button = (render: Parameters<typeof ownsElement>[0], props: Node["props"]) => {
      act(() => root?.unmount());
      mount(page(doc(node("x", "button", props)), { ...defaultRegistry, button: ownsElement(render) }));
    };
    button(link("/app/x"), { href: "/x" });
    button(link("/x/"), { href: "/x" });
    button(link("/app/x?a=1#b"), { href: "/x?a=1#b" });
    button(link("mailto:a@example.com"), { href: "mailto:a@example.com" });
    expect(warnings()).toEqual([]);
    button(link("https://other.example/x"), { href: "/x" });
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]).toMatch(/"button" draws a different link/);
  });

  it("leaves the link of any other node type alone", () => {
    custom("own-cta", ({ element }) => <a {...element.props} href="/somewhere">x</a>);
    expect(warnings()).toEqual([]);
  });

  it("waits for lazy content, and follows a portal", async () => {
    let load: (module: { default: (props: object) => ReactElement }) => void = () => {};
    const Late = lazy(() => new Promise<{ default: (props: object) => ReactElement }>((resolve) => { load = resolve; }));
    custom("own-lazy", ({ element }) => <Suspense fallback={<i>...</i>}><Late {...element.props} /></Suspense>);
    await act(async () => { load({ default: (props) => <b {...props}>here</b> }); });
    later();
    expect(container.textContent).toBe("here");
    expect(container.querySelectorAll("template")).toHaveLength(0);
    expect(warnings()).toEqual([]);

    act(() => root?.unmount());
    custom("own-portal", ({ element }) => createPortal(<b {...element.props} />, document.body));
    later();
    expect(warnings()).toEqual([]);
  });

  it("works in another document and in StrictMode", () => {
    const frame = document.body.appendChild(document.createElement("iframe"));
    const host = frame.contentDocument!.body;
    const registry = { ...defaultRegistry, "own-frame": ownsElement(({ element }) => <b {...element.props} />) };
    act(() => {
      root = createRoot(host);
      root.render(<StrictMode>{page(doc(node("x", "own-frame", {})), registry)}</StrictMode>);
    });
    later();
    expect(host.innerHTML).toBe('<b data-cms="x"></b>');
    expect(warnings()).toEqual([]);
    act(() => root?.unmount());
    root = undefined;
    frame.remove();
  });

  it("warns when a refused link is drawn deeper down", async () => {
    // "button" was already warned about above, so use a fresh copy of the module.
    vi.resetModules();
    const fresh = await import("../src/react/CmsPage");
    const registry = { ...defaultRegistry, button: ownsElement(({ element, node: n }) => <span {...element.props}><a href={String(n.props.href)}>x</a></span>) };
    mount(<fresh.CmsPage doc={doc(node("x", "button", { label: "x", href: "data:text/html,x" }))} registry={registry} includeStyles={false} />);
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]).toMatch(/"button" draws a link the page did not give it/);
  });

  it("gives the same useId on a server without NODE_ENV and in a production browser", () => {
    const WithId = () => <b id={useId()} />;
    const registry = { ...defaultRegistry, "own-id": ownsElement(({ element }) => <div {...element.props}><WithId /></div>) };
    const ui = page(doc(node("x", "own-id", {})), registry);
    vi.stubEnv("NODE_ENV", "");
    const unset = renderToString(ui);
    vi.stubEnv("NODE_ENV", "production");
    expect(renderToString(ui)).toBe(unset);
  });

  it("says where an owned renderer cannot be used", () => {
    expect(() => own({} as never)).toThrow(/only in the element registry/);
  });

  it("warns when a renderer draws a link after the page refused it", () => {
    mount(page(doc(node("x", "link", { content: "x", href: "data:text/html,x" })), { ...defaultRegistry, link: ownsElement(({ element, node: n }) => <a {...element.props} href={String(n.props.href)}>x</a>) }));
    expect(warnings()).toHaveLength(1);
    expect(warnings()[0]).toMatch(/"link" draws a link the page did not give it/);
  });

  it("does nothing in a production build", () => {
    vi.stubEnv("NODE_ENV", "production");
    custom("own-prod", () => <i>lost</i>);
    expect(warnings()).toEqual([]);
    expect(container.innerHTML).toBe("<i>lost</i>");
  });
});
