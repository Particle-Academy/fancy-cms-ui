/**
 * The page's theme as a chart needs it, shared by the `chart` and `echart`
 * canvases. ECharts paints from values, not CSS, so the tokens are read off the
 * figure, and read again when the page switches between light and dark.
 */
import { useEffect, useState, type RefObject } from "react";
import type { EchartTheme } from "./echart-option";

const FALLBACK_COLORS = ["#7c3aed", "#0f766e", "#c2410c", "#1d4ed8", "#be185d", "#4d7c0f"];
const FALLBACK_TEXT = "rgb(51, 65, 85)";
const RGB = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/;

/**
 * A computed colour as `rgb()`. A browser keeps `oklch()` and the like as
 * written, and neither ECharts nor `withAlpha` reads those; a canvas pixel says
 * what they are.
 */
function toRgb(color: string): string {
  if (RGB.test(color)) return color;
  try {
    const canvas = document.createElement("canvas").getContext("2d");
    if (!canvas) return color;
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return a === 255 ? `rgb(${r}, ${g}, ${b})` : color;
  } catch {
    return color;
  }
}

function withAlpha(color: string, alpha: number): string {
  const m = RGB.exec(color);
  return m ? `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})` : color;
}

/** Theme tokens as the page resolved them, read off the chart's figure. */
function readPageTheme(el: Element | null): EchartTheme {
  const figure = el?.closest("figure") ?? el;
  if (!figure || typeof getComputedStyle !== "function") return { colors: FALLBACK_COLORS, text: FALLBACK_TEXT, rule: withAlpha(FALLBACK_TEXT, 0.2) };
  const style = getComputedStyle(figure);
  const colors = [1, 2, 3, 4, 5, 6].map((i) => style.getPropertyValue(`--cms-chart-${i}`).trim()).filter(Boolean);
  const text = toRgb(style.color || FALLBACK_TEXT);
  return { colors: colors.length ? colors : FALLBACK_COLORS, text, rule: withAlpha(text, 0.2) };
}

/** The theme at `ref`: null until mounted, then kept current through a light/dark switch. */
export function usePageTheme(ref: RefObject<Element | null>): EchartTheme | null {
  const [theme, setTheme] = useState<EchartTheme | null>(null);
  useEffect(() => {
    // Equal colours keep the same object, so an unrelated change on <html> does not redraw the chart.
    const read = () => {
      const next = readPageTheme(ref.current);
      setTheme((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    };
    read();
    // Follow a light/dark switch: the kit flips a class or data-theme on <html>.
    if (typeof MutationObserver !== "function" || typeof document === "undefined") return;
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
    return () => observer.disconnect();
  }, [ref]);
  return theme;
}
