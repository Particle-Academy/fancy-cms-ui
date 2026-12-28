/**
 * The `echart` node's figure content. Server and first paint: the caption and
 * the summary, the same bytes as FancyCms\Render\PageRenderer. In the browser,
 * once the node nears the viewport and its option passes the validator, the
 * canvas (src/islands/echart.tsx, fancy-echarts) appears between them,
 * `aria-hidden`: the summary is the text alternative.
 *
 * An option the validator refuses is never drawn. The figure then carries
 * `data-cms-echart-refused`, whose value is the first refused path. It is set in
 * the browser only, so the server's markup stays the same bytes in both renderers.
 */
import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import type { ElementContext } from "./registry";
import { IslandBoundary, resolvedProps, useIsland } from "./islands";
import { echartModel, resolveDeep, validateEchartOption } from "../islands/echart-option";
import { getPath } from "./registry";
import { isDevelopment } from "./development";

const warned = new Set<string>();

/** Marks the figure around it with the refused path. It draws nothing, and only after mount, so hydration sees the server's markup. */
function RefusedMark({ id, path }: { id: string; path: string }): ReactElement | null {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const key = JSON.stringify([id, path]);
    if (!isDevelopment() || warned.has(key)) return;
    warned.add(key);
    console.warn(`[fancy-cms] The echart node "${id}" is not drawn: its option is refused at ${path}.`);
  }, [id, path]);
  const mark = useCallback(
    (el: HTMLTemplateElement | null) => {
      const figure = el?.closest("[data-cms-echart]");
      figure?.setAttribute("data-cms-echart-refused", path);
      return () => figure?.removeAttribute("data-cms-echart-refused");
    },
    [path],
  );
  return mounted ? <template ref={mark} /> : null;
}

function EchartFigure({ ctx }: { ctx: ElementContext }): ReactElement {
  const props = resolvedProps(ctx);
  const m = echartModel(props);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  // Bindings at any depth of the option resolve against the page data, and the
  // resolved option is validated again: host data is data, never markup.
  const option = resolveDeep(m.option, (path) => getPath(ctx.data, path));
  const refused = validateEchartOption(m.option)[0] ?? validateEchartOption(option, { bindings: false })[0];
  const valid = refused === undefined;
  const Canvas = useIsland(ctx.islands?.echart?.load, valid, summaryRef);
  const [failed, setFailed] = useState(false);
  return (
    <>
      {m.title ? <figcaption>{m.title}</figcaption> : null}
      {/* The loaded canvas outlives a change of data, so `valid` is asked on every render. */}
      {valid && Canvas !== null && !failed ? (
        <IslandBoundary onError={() => setFailed(true)}>
          <div data-cms-echart-canvas="" aria-hidden="true">
            <Canvas props={{ ...props, option, height: m.height }} node={ctx.node} data={ctx.data} />
          </div>
        </IslandBoundary>
      ) : null}
      {m.summary ? (
        <p ref={summaryRef} data-cms-echart-summary="">
          {m.summary}
        </p>
      ) : null}
      {/* No option yet is not a refusal: an echart just inserted renders its text only. */}
      {refused !== undefined && m.option !== undefined && m.option !== null ? <RefusedMark id={ctx.node.id} path={refused} /> : null}
    </>
  );
}

export function renderEchart(ctx: ElementContext): ReactNode {
  return <EchartFigure ctx={ctx} />;
}
