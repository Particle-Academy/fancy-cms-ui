/**
 * react-fancy's SVG charts as one island: `kind` picks the member (bar,
 * horizontal-bar, stacked-bar, line, area, pie, donut, sparkline). The figure's
 * caption names it; the server render is the text fallback (title and data).
 *
 * Values go to the chart as they are: it decides what is a number and what is
 * missing (react-fancy 6.36.0), so nothing is dropped or turned into 0 here.
 */
import type { ReactElement } from "react";
import { Chart } from "@particle-academy/react-fancy";
import type { IslandComponent, IslandComponentProps } from "../../react/islands";

const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
// `number` is the type react-fancy had before 6.36.0; a value may also be null
// here, or whatever a page's data holds.
type Point = { label: string; value: number; color?: string };
type Series = { label: string; data: number[]; color?: string };

function points(v: unknown): Point[] {
  return list<Point>(v).filter((p) => p && typeof p.label === "string");
}
function series(v: unknown): Series[] {
  return list<Series>(v).filter((s) => s && typeof s.label === "string" && Array.isArray(s.data));
}

const WORDS = ["missing", "noValue", "incomplete"] as const;

/** The words an author set, as the prop every chart takes since 6.36.0. */
function valueWords(v: unknown): object {
  if (v === null || typeof v !== "object") return {};
  const given = v as Record<string, unknown>;
  const words = Object.fromEntries(WORDS.filter((k) => typeof given[k] === "string").map((k) => [k, given[k]]));
  return Object.keys(words).length > 0 ? { valueLabels: words } : {};
}

function KitChart({ props }: IslandComponentProps): ReactElement {
  const title = typeof props.title === "string" ? props.title : "";
  const height = typeof props.height === "number" ? props.height : undefined;
  const labels = list<string>(props.labels).map(String);
  const words = valueWords(props.valueLabels);
  const body = (() => {
    switch (props.kind) {
      case "horizontal-bar":
        return <Chart.HorizontalBar {...words} data={points(props.data)} height={height} showValues />;
      // `responsive`: these draw at a fixed 500px unless told to fit their box.
      case "stacked-bar":
        return <Chart.StackedBar {...words} labels={labels} series={series(props.series)} height={height} responsive />;
      case "line":
        return <Chart.Line {...words} labels={labels} series={series(props.series)} height={height} responsive />;
      case "area":
        return <Chart.Area {...words} labels={labels} series={series(props.series)} height={height} responsive />;
      case "pie":
        return <Chart.Pie {...words} data={points(props.data)} showLabels />;
      case "donut":
        return <Chart.Donut {...words} data={points(props.data)} showLegend />;
      case "sparkline":
        return <Chart.Sparkline {...words} data={list<number>(props.values)} height={height} />;
      default:
        return <Chart.Bar {...words} data={points(props.data)} height={height} showValues />;
    }
  })();
  return (
    <figure role="group" aria-label={title || "Chart"}>
      {title ? <figcaption>{title}</figcaption> : null}
      {body}
    </figure>
  );
}

export const islands: Record<string, IslandComponent> = {
  "react-fancy:Chart": KitChart,
};
