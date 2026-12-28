/** The chart island hands its values to react-fancy untouched: the chart decides what is missing. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: { chart: string; props: Record<string, unknown> }[] = [];
vi.mock("@particle-academy/react-fancy", () => ({
  Chart: new Proxy({}, {
    get: (_, chart: string) => (props: Record<string, unknown>) => {
      calls.push({ chart, props });
      return null;
    },
  }),
}));

const { islands } = await import("../src/kit/families/react-fancy-chart");
const draw = (props: Record<string, unknown>) => {
  renderToStaticMarkup(createElement(islands["react-fancy:Chart"]!, { props } as never));
  return calls.at(-1)!;
};
beforeEach(() => { calls.length = 0; });

describe("react-fancy:Chart", () => {
  it.each([["bar", "Bar"], ["horizontal-bar", "HorizontalBar"], ["pie", "Pie"], ["donut", "Donut"]])("%s keeps a missing value, a real zero and a decimal string", (kind, chart) => {
    const data = [{ label: "Q1", value: null }, { label: "Q2", value: 0 }, { label: "Q3", value: "5.50" }];
    expect(draw({ kind, title: "T", data })).toMatchObject({ chart, props: { data } });
  });

  it.each([["stacked-bar", "StackedBar"], ["line", "Line"], ["area", "Area"]])("%s keeps them too", (kind, chart) => {
    const series = [{ label: "A", data: [1, null, 0] }];
    expect(draw({ kind, title: "T", labels: ["a", "b", "c"], series })).toMatchObject({ chart, props: { series } });
  });

  it("sparkline keeps the place of a missing value", () => {
    expect(draw({ kind: "sparkline", title: "T", values: [1, null, 3] }).props.data).toEqual([1, null, 3]);
  });

  it("drops only what has no label", () => {
    expect(draw({ kind: "bar", title: "T", data: [null, { value: 1 }, { label: "Q1", value: 1 }] }).props.data).toEqual([{ label: "Q1", value: 1 }]);
  });

  it("passes the words for a missing value, and only strings", () => {
    expect(draw({ kind: "bar", title: "T", data: [], valueLabels: { noValue: "kein Wert", missing: 3, other: "x" } }).props.valueLabels).toEqual({ noValue: "kein Wert" });
    for (const valueLabels of [undefined, null, "x", {}]) expect("valueLabels" in draw({ kind: "bar", title: "T", data: [], valueLabels }).props).toBe(false);
  });
});
