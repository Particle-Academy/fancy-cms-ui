import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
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
 */
export function ownsElement(render: (ctx: OwnedElementContext) => ReactNode): ElementRenderer {
  const owned: ElementRenderer = (ctx) => render(ctx as OwnedElementContext);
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

function problemWith(found: readonly Element[], element: OwnedElement): string | null {
  if (found.length === 0) return "has no element with the node's data-cms value, so the page's styles do not reach it";
  if (found.length > 1) return `has ${found.length} elements with the node's data-cms value; exactly one must carry it`;
  const drawn = found[0]!.getAttribute("href");
  const checked = element.props.href;
  // A router may put its base path in front of the checked link.
  if (drawn !== null && (checked === undefined || !drawn.endsWith(checked))) {
    return checked === undefined
      ? "draws a link the page did not give it (the node has no link, or its link was refused)"
      : "draws a different link from the checked one in element.props.href";
  }
  return null;
}

/**
 * @internal Development check of an owned renderer's output. Two markers go
 * around the output for one layout pass and are removed before the browser
 * paints, so only this output is searched: a repeater draws the same node many
 * times, and a page may be on screen twice. The first render has no markers, so
 * hydration sees the server's markup.
 */
function OutputCheck({ type, element, children }: { type: string; element: OwnedElement; children: ReactNode }) {
  const start = useRef<HTMLTemplateElement>(null);
  const end = useRef<HTMLTemplateElement>(null);
  const [phase, setPhase] = useState<"idle" | "probe" | "done">("idle");

  useLayoutEffect(() => {
    if (phase === "idle") {
      setPhase(warned.has(type) ? "done" : "probe");
      return;
    }
    if (phase !== "probe") return;
    const found: Element[] = [];
    for (let at = start.current?.nextSibling ?? null; at && at !== end.current; at = at.nextSibling) {
      if (!(at instanceof Element)) continue;
      for (const candidate of [at, ...at.querySelectorAll("[data-cms]")]) {
        if (candidate.getAttribute("data-cms") === element.props["data-cms"]) found.push(candidate);
      }
    }
    const problem = problemWith(found, element);
    if (problem && !warned.has(type)) {
      warned.add(type);
      console.warn(`[fancy-cms] The ownsElement() renderer for "${type}" ${problem}. Spread element.props onto its root element, last.`);
    }
    setPhase("done");
  }, [phase, type, element]);

  return (
    <>
      {phase === "probe" ? <template key="start" ref={start} /> : null}
      <Fragment key="output">{children}</Fragment>
      {phase === "probe" ? <template key="end" ref={end} /> : null}
    </>
  );
}

/** @internal An owned renderer's output, checked in a development build. */
export function ownedOutput(type: string, element: OwnedElement, output: ReactNode) {
  return isDevelopment() ? <OutputCheck type={type} element={element}>{output}</OutputCheck> : <>{output}</>;
}
