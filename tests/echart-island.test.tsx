// @vitest-environment jsdom
/** The echart node's lazily loaded canvas (fancy-echarts is the recording stub, vitest.config.ts). */
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import EchartCanvas from "../src/islands/echart";
import ChartCanvas from "../src/islands/chart";
import { stub } from "./stubs/fancy-echarts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("EchartCanvas", () => {
  it("draws the option in rich-text tooltip mode and marks its island mounted", async () => {
    stub.reset();
    const island = document.createElement("figure");
    island.setAttribute("data-cms-island", "echart");
    document.body.appendChild(island);
    const root = createRoot(island);
    await act(async () => {
      root.render(<EchartCanvas props={{ option: { tooltip: {}, series: [{ type: "bar", data: [1, 2] }] }, height: 200 }} node={{ id: "e", type: "echart", parent: null, order: "a0", props: {}, style: { base: {} } } as never} />);
    });
    expect(island.getAttribute("data-cms-island-ready")).toBe("echart");
    const option = stub.renders.at(-1)!.option as { tooltip: { renderMode: string } };
    expect(option.tooltip.renderMode).toBe("richText");
    await act(async () => root.unmount());
    expect(island.hasAttribute("data-cms-island-ready")).toBe(false);
    island.remove();
  });

  it.each([["echart", EchartCanvas, { option: { series: [{ type: "bar", data: [1] }] } }], ["chart", ChartCanvas, { kind: "column", categories: ["A"], series: [{ name: "One", data: [1] }] }]] as const)(
    "%s follows a light/dark switch without a new chart, and stops watching when it goes",
    async (type, Canvas, props) => {
      stub.reset();
      const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
      const style = document.createElement("style");
      style.textContent = "figure { color: rgb(15, 23, 42); --cms-chart-1: #111111 } .dark figure { color: rgb(226, 232, 240); --cms-chart-1: #eeeeee }";
      document.head.appendChild(style);
      const figure = document.createElement("figure");
      document.body.appendChild(figure);
      const root = createRoot(figure);
      const node = { id: "e", type, parent: null, order: "a0", props: {}, style: { base: {} } } as never;
      const last = () => stub.renders.at(-1)!.option as { color: string[]; textStyle: { color: string } };
      await act(async () => root.render(<Canvas props={props} node={node} />));
      const drawn = figure.querySelector("[data-stub-echart]");
      expect(last()).toMatchObject({ color: ["#111111"], textStyle: { color: "rgb(15, 23, 42)" } });

      await act(async () => document.documentElement.classList.add("dark"));
      expect(last()).toMatchObject({ color: ["#eeeeee"], textStyle: { color: "rgb(226, 232, 240)" } });
      expect(figure.querySelector("[data-stub-echart]")).toBe(drawn);

      const renders = stub.renders.length;
      await act(async () => document.documentElement.classList.add("unrelated"));
      expect(stub.renders).toHaveLength(renders);

      await act(async () => root.unmount());
      expect(disconnect).toHaveBeenCalledTimes(1);
      document.documentElement.className = "";
      disconnect.mockRestore();
      figure.remove();
      style.remove();
    },
  );
});
