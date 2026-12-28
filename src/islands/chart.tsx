/**
 * The chart island's browser module, loaded only by `import("../islands/chart")`
 * from the island registry — never statically — so `@particle-academy/fancy-echarts`
 * and echarts reach a page's bundle as a separate chunk that is fetched only
 * when a chart with data scrolls near the viewport.
 *
 * fancy-echarts is an optional peer of this package. A host that places charts
 * installs it; one that does not never loads this file.
 */
import { useMemo, useRef, type ReactElement } from "react";
import { EChart, registerAll } from "@particle-academy/fancy-echarts";
import type { IslandComponentProps } from "../react/islands";
import { chartModel } from "../render/infographics";
import { chartOption } from "./chart-option";
import { usePageTheme } from "./page-theme";

// Registration is per bundle entry (fancy-echarts' README). Done on first
// render, so loading this module is what credits fancy-echarts, not importing
// the CMS renderer.
let registered = false;
function ensureRegistered(): void {
  if (!registered) {
    registerAll();
    registered = true;
  }
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function ChartCanvas({ props }: IslandComponentProps): ReactElement {
  ensureRegistered();
  const ref = useRef<HTMLDivElement>(null);
  const palette = usePageTheme(ref);

  const model = chartModel(props);
  const option = useMemo(() => (palette ? chartOption(model, palette, prefersReducedMotion()) : null), [palette, JSON.stringify(props)]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={ref} style={{ width: "100%", height: "100%" }}>
      {option ? <EChart option={option} renderer="svg" style={{ width: "100%", height: "100%" }} /> : null}
    </div>
  );
}
