/**
 * The page's colours in an ECharts option, wherever ECharts would otherwise use
 * a colour of its own. Pure, so it is tested without echarts.
 *
 * ECharts' global `textStyle` is only a fallback: most components have a default
 * text colour that beats it, a grey chosen for a white page. TEXTS, AXES and the
 * rest below are the ones whose `defaultOption` in echarts 6.1.0 names a colour
 * AND that draw straight on the page. Tooltips and axis pointer labels paint
 * their own background, so they are left alone.
 */
import type { EchartTheme } from "./echart-option";

type Obj = Record<string, unknown>;
type Rgba = [r: number, g: number, b: number, a: number];

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** A hex or `rgb()` colour, or null for any other form. */
function rgba(color: unknown): Rgba | null {
  if (typeof color !== "string") return null;
  const c = color.trim().toLowerCase();
  if (c === "transparent") return [0, 0, 0, 0];
  if (c === "white") return [255, 255, 255, 1];
  if (c === "black") return [0, 0, 0, 1];
  if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(c)) {
    const digits = c.length < 6 ? [...c.slice(1)].map((d) => d + d).join("") : c.slice(1);
    const at = (i: number) => parseInt(digits.slice(i, i + 2) || "ff", 16);
    return [at(0), at(2), at(4), at(6) / 255];
  }
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?\s*\)$/.exec(c);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])] : null;
}

/** WCAG relative luminance, 0 to 1. */
function luminance([r, g, b]: Rgba): number {
  const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(a: Rgba, b: Rgba): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Whether the author coloured a style, in the older nested `textStyle` form too, which ECharts copies over `color`. */
const coloured = (style: unknown): boolean => isObj(style) && (style.color !== undefined || (isObj(style.textStyle) && style.textStyle.color !== undefined));

/** A copy of `component` with `color` in each named style, unless the author set one there or in `inherited`. */
function fillStyles(component: Obj, keys: readonly string[], color: string, inherited?: unknown): Obj {
  const out = { ...component };
  for (const key of keys) {
    const style = out[key];
    if (style !== undefined && !isObj(style)) continue;
    if (coloured(style) || (isObj(inherited) && coloured(inherited[key]))) continue;
    out[key] = { ...style, color };
  }
  return out;
}

/** The same for the `lineStyle` of each named line. */
function fillLines(component: Obj, keys: readonly string[], color: string, inherited?: unknown): Obj {
  const out = { ...component };
  for (const key of keys) {
    const line = out[key];
    if (line === undefined || isObj(line)) out[key] = fillStyles(line ?? {}, ["lineStyle"], color, isObj(inherited) ? inherited[key] : undefined);
  }
  return out;
}

/** The text styles of each component. */
const TEXTS: Record<string, readonly string[]> = {
  title: ["textStyle", "subtextStyle"],
  legend: ["textStyle", "pageTextStyle", "selectorLabel"],
  visualMap: ["textStyle"],
  dataZoom: ["textStyle"],
  calendar: ["dayLabel", "monthLabel", "yearLabel"],
};

const AXES = ["xAxis", "yAxis", "radiusAxis", "angleAxis", "singleAxis", "parallelAxis"];
const AXIS_LINES = ["axisLine", "splitLine", "minorSplitLine"];

function fillComponents(out: Obj, text: string, rule: string): void {
  const each = (key: string, fill: (component: Obj) => Obj) => {
    const value = out[key];
    if (Array.isArray(value)) out[key] = value.map((item: unknown) => (isObj(item) ? fill(item) : item));
    else if (isObj(value)) out[key] = fill(value);
  };
  const parallels: unknown[] = Array.isArray(out.parallel) ? out.parallel : [out.parallel];

  for (const [key, styles] of Object.entries(TEXTS)) each(key, (c) => fillStyles(c, styles, text));
  for (const key of AXES) {
    each(key, (axis) => {
      // ECharts merges parallelAxisDefault UNDER the axis, so filling the axis would cover a colour written there.
      const parallel = key === "parallelAxis" ? parallels[typeof axis.parallelIndex === "number" ? axis.parallelIndex : 0] : undefined;
      const inherited = isObj(parallel) ? parallel.parallelAxisDefault : undefined;
      return fillLines(fillStyles(axis, ["axisLabel", "nameTextStyle"], text, inherited), AXIS_LINES, rule, inherited);
    });
  }
  each("radar", (radar) => {
    // `name` is the older spelling, which ECharts reads only while `axisName` is absent.
    const name = radar.axisName === undefined && radar.name !== undefined ? "name" : "axisName";
    return fillLines(fillStyles(radar, [name, "axisLabel"], text), ["axisLine", "splitLine"], rule);
  });
  each("calendar", (calendar) => fillLines(calendar, ["splitLine"], rule));
  each("series", (series) => (series.type === "gauge" ? fillStyles(series, ["axisLabel", "title", "detail"], text) : series));
}

/** A copy of `option` with the page's text and rule colours where the author set none. */
export function withPageColours(option: Obj, theme: EchartTheme): Obj {
  const out: Obj = { ...option };
  const own: Obj = isObj(out.textStyle) ? out.textStyle : {};
  const page = rgba(theme.text);

  // A chart with a background of its own is not drawn on the page's. Where the
  // page's text would not show on it, ECharts keeps its own colours.
  const background = rgba(out.backgroundColor);
  const painted = out.backgroundColor !== undefined && out.backgroundColor !== null && background?.[3] !== 0;
  const lost = painted && page !== null && background !== null && contrast(page, background) < 3;

  const text = typeof own.color === "string" ? own.color : lost ? null : theme.text;
  if (text !== null) {
    out.textStyle = { color: text, ...own };
    fillComponents(out, text, theme.rule);
  }

  // A label outside its shape, such as a pie's, ignores `textStyle`: ECharts
  // makes it dark or light by `darkMode`. A mid-tone text colour does not say which.
  if (out.darkMode === undefined && !painted && page !== null) {
    const light = luminance(page);
    if (light > 0.4) out.darkMode = true;
    else if (light < 0.2) out.darkMode = false;
  }
  return out;
}
