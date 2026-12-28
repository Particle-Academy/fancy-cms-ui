/**
 * The echart node's option validator. tests/fixtures/echart-options.json is
 * byte-identical in particle-academy/fancy-cms, whose EchartOption must return
 * the same paths, so the two validators cannot disagree about what is safe.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { echartModel, echartRenderOption, resolveDeep, validateEchartOption } from "../src/islands/echart-option";

const fixturePath = resolve(__dirname, "fixtures/echart-options.json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as { cases: { name: string; option: unknown; errors: string[] }[] };

describe("validateEchartOption", () => {
  it.each(fixture.cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    expect(validateEchartOption(c.option)).toEqual(c.errors);
  });

  it("refuses a binding once the option is resolved", () => {
    expect(validateEchartOption({ series: [{ type: "bar", data: { $bind: "a" } }] }, { bindings: false })).toEqual(["$.series[0].data"]);
  });

  it("validates again after resolution, so bound host data cannot smuggle markup in", () => {
    const option = { series: [{ type: "bar", name: { $bind: "label" }, data: [1] }] };
    expect(validateEchartOption(option)).toEqual([]);
    const resolved = resolveDeep(option, (p) => (p === "label" ? "<b>x</b>" : undefined));
    expect(validateEchartOption(resolved, { bindings: false })).toEqual(["$.series[0].name"]);
  });

  it("reads __proto__ as a column from decoded JSON, not from an object literal", () => {
    const named = fixture.cases.find((c) => c.name === "prototype words stay refused as columns")!;
    const { dataset } = named.option as { dataset: { source: object[] }[] };
    expect(Object.keys(dataset[0]!.source[0]!)).toContain("__proto__");
  });

  it("draws bound rows whose columns are denied words elsewhere, and still refuses markup in them", () => {
    const option = { dataset: { source: { $bind: "rows" } }, series: [{ type: "bar" }] };
    const check = (rows: unknown) => validateEchartOption(resolveDeep(option, () => rows), { bindings: false });
    expect(check([{ bucket: "Nov", target: 2 }])).toEqual([]);
    expect(check([{ bucket: "<i>Nov</i>", target: Infinity }])).toEqual(["$.dataset.source[0].bucket", "$.dataset.source[0].target"]);
    expect(check([{ $bind: "again" }])).toEqual(["$.dataset.source[0]"]);
    expect(check([{ target: () => 1 }])).toEqual(["$.dataset.source[0].target"]);
  });

  it("the PHP copy of the fixture is identical when the sibling is checked out", () => {
    const theirs = resolve(__dirname, "../../fancy-cms/tests/fixtures/echart-options.json");
    if (!existsSync(theirs)) return;
    expect(readFileSync(fixturePath, "utf8")).toBe(readFileSync(theirs, "utf8"));
  });
});

describe("echartRenderOption", () => {
  const theme = { colors: ["#111111"], text: "#222222", rule: "#333333" };
  it("forces rich-text tooltips, confines them, and turns off the aria layer", () => {
    const out = echartRenderOption({ tooltip: { trigger: "item" }, series: [] }, theme, false);
    expect(out.tooltip).toEqual({ trigger: "item", renderMode: "richText", confine: true });
    expect(out.aria).toEqual({ enabled: false });
    expect(out.color).toEqual(["#111111"]);
  });
  it("keeps the author's colours and drops animation under reduced motion", () => {
    const out = echartRenderOption({ color: ["#abcdef"], series: [] }, theme, true);
    expect(out.color).toEqual(["#abcdef"]);
    expect(out.animation).toBe(false);
  });

  const page = { colors: ["#111111"], text: "rgb(226, 232, 240)", rule: "rgba(226, 232, 240, 0.2)" };
  const draw = (option: Record<string, unknown>, t = page) => echartRenderOption(option, t, false) as Record<string, any>;
  const ink = { color: page.text };
  const line = { lineStyle: { color: page.rule } };

  it.each(["xAxis", "yAxis", "radiusAxis", "angleAxis", "singleAxis", "parallelAxis"])("gives %s the page's colours, one or a list", (key) => {
    const filled = { type: "value", axisLabel: ink, nameTextStyle: ink, axisLine: line, splitLine: line, minorSplitLine: line };
    expect(draw({ [key]: { type: "value" } })[key]).toEqual(filled);
    expect(draw({ [key]: [{ type: "value" }, { type: "value", axisLabel: { rotate: 30 } }] })[key]).toEqual([filled, { ...filled, axisLabel: { rotate: 30, ...ink } }]);
  });

  it("gives every component whose default beats textStyle the page's text colour", () => {
    const out = draw({ title: { text: "T" }, legend: [{}, { bottom: 0 }], visualMap: {}, dataZoom: [{ type: "slider" }], radar: { indicator: [] }, calendar: {}, series: [{ type: "gauge" }, { type: "bar" }] });
    expect(out.title).toEqual({ text: "T", textStyle: ink, subtextStyle: ink });
    expect(out.legend).toEqual([{ textStyle: ink, pageTextStyle: ink, selectorLabel: ink }, { bottom: 0, textStyle: ink, pageTextStyle: ink, selectorLabel: ink }]);
    expect(out.visualMap).toEqual({ textStyle: ink });
    expect(out.dataZoom).toEqual([{ type: "slider", textStyle: ink }]);
    expect(out.radar).toEqual({ indicator: [], axisName: ink, axisLabel: ink, axisLine: line, splitLine: line });
    expect(out.calendar).toEqual({ dayLabel: ink, monthLabel: ink, yearLabel: ink, splitLine: line });
    expect(out.series).toEqual([{ type: "gauge", axisLabel: ink, title: ink, detail: ink }, { type: "bar" }]);
  });

  it("adds no component the author left out", () => {
    expect(Object.keys(draw({ series: [] })).sort()).toEqual(["aria", "color", "darkMode", "series", "textStyle"]);
  });

  it("never covers a colour the author wrote", () => {
    const red = { color: "red" };
    const option = {
      title: { textStyle: red }, legend: { textStyle: { textStyle: red } }, visualMap: { textStyle: red },
      xAxis: { axisLabel: red, nameTextStyle: red, axisLine: { lineStyle: red }, splitLine: { show: true, lineStyle: { ...red, width: 2 } } },
      yAxis: { axisLabel: { textStyle: red } },
      radar: { name: { textStyle: red } },
      parallel: { parallelAxisDefault: { axisLabel: red, axisLine: { lineStyle: red } } },
      parallelAxis: [{ dim: 0 }],
      series: [{ type: "gauge", detail: red }],
    };
    const out = draw(option);
    expect(out.title.textStyle).toEqual(red);
    expect(out.legend.textStyle).toEqual({ textStyle: red });
    expect(out.visualMap.textStyle).toEqual(red);
    expect(out.xAxis).toMatchObject(option.xAxis);
    expect(out.yAxis.axisLabel).toEqual({ textStyle: red });
    expect(out.radar.name).toEqual({ textStyle: red });
    expect(out.radar).not.toHaveProperty("axisName");
    expect(out.parallelAxis[0]).not.toHaveProperty("axisLabel");
    expect(out.parallelAxis[0]).toMatchObject({ dim: 0, axisLine: {}, splitLine: line, nameTextStyle: ink });
    expect(out.parallelAxis[0].axisLine).not.toHaveProperty("lineStyle");
    expect(out.series[0].detail).toEqual(red);
  });

  it("an author's global textStyle colour is the one filled in", () => {
    const out = draw({ textStyle: { color: "teal", fontSize: 14 }, legend: {} });
    expect(out.textStyle).toEqual({ color: "teal", fontSize: 14 });
    expect(out.legend.textStyle).toEqual({ color: "teal" });
  });

  it("leaves ECharts' colours on a background the page's text would not show on", () => {
    const white = draw({ backgroundColor: "#fff", legend: {}, xAxis: {} });
    expect(white.legend).toEqual({});
    expect(white.xAxis).toEqual({});
    expect(white).not.toHaveProperty("darkMode");
    expect(draw({ backgroundColor: "#0f172a", legend: {} }).legend.textStyle).toEqual(ink);
    expect(draw({ backgroundColor: "transparent", legend: {} }).legend.textStyle).toEqual(ink);
  });

  it("says whether the page is dark, for labels that ignore textStyle", () => {
    expect(draw({}).darkMode).toBe(true);
    expect(draw({}, { ...page, text: "rgb(15, 23, 42)" }).darkMode).toBe(false);
    expect(draw({}, { ...page, text: "oklch(0.7 0.1 200)" })).not.toHaveProperty("darkMode");
    expect(draw({ darkMode: false }).darkMode).toBe(false);
  });

  it("does not change the option it is given", () => {
    const freeze = (v: unknown): unknown => {
      if (typeof v === "object" && v !== null) Object.values(Object.freeze(v)).forEach(freeze);
      return v;
    };
    const option = { title: {}, legend: [{}], xAxis: { axisLabel: {}, axisLine: { lineStyle: {} } }, radar: {}, calendar: [{}], tooltip: {}, series: [{ type: "gauge", title: {} }] };
    const before = structuredClone(option);
    draw(freeze(option) as Record<string, unknown>);
    expect(option).toEqual(before);
  });
});

describe("echartModel", () => {
  it("clamps the height and reads title and summary as text", () => {
    expect(echartModel({ title: "T", summary: "S", height: 5000 })).toMatchObject({ title: "T", summary: "S", height: 800 });
    expect(echartModel({}).height).toBe(320);
  });
});
