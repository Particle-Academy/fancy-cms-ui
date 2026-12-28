import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ElementContext, ElementRenderer } from "./registry";

/**
 * Everything the page would have put on the node's own element. Spread it onto
 * the root element of an {@link ownsElement} renderer, last.
 */
export interface OwnedElementProps {
  /** The handle the page's CSS targets. It must end up on exactly one element. */
  "data-cms": string;
  className?: string;
  /** The node's in-page anchor. */
  id?: string;
  /** The checked link. Absent when the node has no link, or when it was refused. */
  href?: string;
  rel?: string;
  role?: string;
  "aria-label"?: string;
  "aria-hidden"?: "true";
  /** On a `table`, which scrolls sideways on a narrow screen. */
  tabIndex?: number;
  [attribute: `data-cms-${string}`]: string | undefined;
}

export interface OwnedElement {
  /** The tag the page would have used: `a` for a link, `div` or `span` without one. */
  tag: string;
  props: OwnedElementProps;
  /**
   * True when the author wrote a link and the page refused it as unsafe. There
   * is no `props.href` then; do not reach for `node.props.href` instead.
   */
  hrefRefused: boolean;
}

export interface OwnedElementContext extends ElementContext {
  element: OwnedElement;
}

// A registered symbol: the marker must survive this module being loaded twice
// (an ESM and a CJS copy of the package in one app).
const OWNS = Symbol.for("@particle-academy/fancy-cms-ui/owns-element");

/**
 * Mark a custom renderer as drawing the node's OWN element. The page then adds
 * no element around the output, and hands the renderer `element`: spread
 * `element.props` onto the root. Without this, a renderer's output goes INSIDE
 * the element the page creates, so a custom link would become a link in a link.
 *
 * ```tsx
 * button: ownsElement(({ element, text, node }) => (
 *   <Button {...element.props}>{text(node.props.label)}</Button>
 * ))
 * ```
 *
 * It belongs in the element registry (`registry`). An island's `fallback` goes
 * inside the page's element, so it cannot own one.
 */
export function ownsElement(render: (ctx: OwnedElementContext) => ReactNode): ElementRenderer {
  const owned: ElementRenderer = (ctx) => {
    if (!("element" in ctx)) throw new Error("[fancy-cms] An ownsElement() renderer works only in the element registry the page renders with.");
    return render(ctx as OwnedElementContext);
  };
  Object.defineProperty(owned, OWNS, { value: true });
  return owned;
}

/** @internal */
export function isOwned(render: ElementRenderer | undefined): boolean {
  return render !== undefined && (render as unknown as Record<symbol, unknown>)[OWNS] === true;
}

// Bundlers replace `process.env.NODE_ENV` textually; without one, the
// `process` lookup throws in a browser, which means "not a development build".
function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

const warned = new Set<string>();

/** How long output without the handle may take to arrive (lazy content) before it is a problem. */
const LATE_MS = 5000;

const withoutTrailingSlash = (path: string) => (path.endsWith("/") ? path.slice(0, -1) : path);

/** The same link, allowing what a router may do to it: a base path in front, a slash at the end. */
function sameLink(drawn: string, checked: string, base: string): boolean {
  if (drawn === checked) return true;
  try {
    const a = new URL(drawn, base);
    const b = new URL(checked, base);
    if (a.href === b.href) return true;
    return (
      /^https?:$/.test(a.protocol) && a.origin === b.origin && a.search === b.search && a.hash === b.hash &&
      withoutTrailingSlash(a.pathname).endsWith(withoutTrailingSlash(b.pathname))
    );
  } catch {
    return false;
  }
}

function problemWith(type: string, found: readonly Element[], element: OwnedElement): string | null {
  if (found.length === 0) return "has no element with the node's data-cms value, so the page's styles do not reach it";
  if (found.length > 1) return `has ${found.length} elements with the node's data-cms value; exactly one must carry it`;
  // Only these two carry a link the page checks; another type's link is its own.
  if (type !== "button" && type !== "link") return null;
  const root = found[0]!;
  const checked = element.props.href;
  if (checked === undefined) {
    return root.hasAttribute("href") || (element.hrefRefused && root.querySelector("[href]"))
      ? "draws a link the page did not give it (the node has no link, or its link was refused)"
      : null;
  }
  const drawn = root.getAttribute("href");
  return drawn !== null && !sameLink(drawn, checked, root.ownerDocument.baseURI)
    ? "draws a different link from the checked one in element.props.href"
    : null;
}

/**
 * @internal Development check of an owned renderer's output. Two markers go
 * around the output for one layout pass and are removed before the browser
 * paints, so only this output is searched: a repeater draws the same node many
 * times, and a page may be on screen twice. The first render has no markers, so
 * hydration sees the server's markup. Output without the handle is looked at
 * again later, because lazy content may still be loading.
 */
function OutputCheck({ type, element, children }: { type: string; element: OwnedElement; children: ReactNode }) {
  const start = useRef<HTMLTemplateElement>(null);
  const end = useRef<HTMLTemplateElement>(null);
  const [phase, setPhase] = useState<"idle" | "probe" | "late" | "recheck" | "done">("idle");

  useLayoutEffect(() => {
    if (phase === "idle") {
      setPhase(warned.has(type) ? "done" : "probe");
      return;
    }
    if (phase !== "probe" && phase !== "recheck") return;
    const id = element.props["data-cms"];
    const carries = (candidate: Element) => candidate.getAttribute("data-cms") === id;
    const found: Element[] = [];
    for (let at = start.current?.nextSibling ?? null; at && at !== end.current; at = at.nextSibling) {
      // Not `instanceof`: the page may be rendered into another document.
      if (at.nodeType !== 1) continue;
      found.push(...[at as Element, ...(at as Element).querySelectorAll("[data-cms]")].filter(carries));
    }
    if (found.length === 0 && phase === "probe") {
      setPhase("late");
      return;
    }
    // A portal draws it elsewhere in the document, where the styles still reach it.
    const elsewhere = found.length === 0 && [...(start.current?.ownerDocument.querySelectorAll("[data-cms]") ?? [])].some(carries);
    const problem = elsewhere ? null : problemWith(type, found, element);
    if (problem && !warned.has(type)) {
      warned.add(type);
      console.warn(`[fancy-cms] The ownsElement() renderer for "${type}" ${problem}. Spread element.props onto its root element, last.`);
    }
    setPhase("done");
  }, [phase, type, element]);

  useEffect(() => {
    if (phase !== "late") return;
    const timer = setTimeout(() => setPhase("recheck"), LATE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const probing = phase === "probe" || phase === "recheck";

  return (
    <>
      {probing ? <template key="start" ref={start} /> : null}
      <Fragment key="output">{children}</Fragment>
      {probing ? <template key="end" ref={end} /> : null}
    </>
  );
}

/** The output with no check, in {@link OutputCheck}'s shape. */
function Output({ children }: { children: ReactNode }) {
  return (
    <>
      {null}
      <Fragment key="output">{children}</Fragment>
      {null}
    </>
  );
}

/**
 * @internal An owned renderer's output, checked in a development build. Both
 * branches have the same shape: `useId` depends on it, and a server started
 * without NODE_ENV counts as development while its browser build does not.
 */
export function ownedOutput(type: string, element: OwnedElement, output: ReactNode) {
  return isDevelopment() ? <OutputCheck type={type} element={element}>{output}</OutputCheck> : <Output>{output}</Output>;
}
