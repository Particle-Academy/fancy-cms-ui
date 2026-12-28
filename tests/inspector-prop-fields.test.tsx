// @vitest-environment jsdom
/**
 * The fields built from descriptions, driven through the DOM in both
 * inspectors and both ownership modes of `Editor`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { emptyDoc, type Json, type Node, type PageDoc } from "../src/document/types";
import { reduce } from "../src/document/reduce";
import type { PageOp } from "../src/document/ops";
import { Editor, type EditorProps } from "../src/editor/Editor";
import { Inspector } from "../src/editor/Inspector";
import { NodeInspector } from "../src/editor/NodeInspector";
import { EditablePage } from "../src/editor/EditablePage";
import { FieldSession } from "../src/editor/fields/session";
import { defaultIslands, defineIsland, registerIslands } from "../src/react/islands";
import { KIT_ISLAND_CATALOGUE } from "../src/kit";
import { INSPECTOR_FIELD_LABELS, type InspectorFieldsOptions } from "../src/editor/fields/labels";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page = (...nodes: [string, string, Record<string, unknown>][]): PageDoc => {
  const doc = emptyDoc("p");
  nodes.forEach(([id, type, props], i) => { doc.nodes[id] = { id, type, parent: null, order: `a${i}`, props: props as Node["props"], style: { base: {} } }; });
  return doc;
};
const BIND = { $bind: "sales.total", $source: ["sales"], $params: { by: "month" }, $scope: { team: { $input: "team" } } };

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

const show = (el: ReactElement) => act(() => root.render(el));
const $ = <T extends HTMLElement = HTMLInputElement>(sel: string): T => {
  const el = host.querySelector<T>(sel);
  if (!el) throw new Error(`nothing matches ${sel}`);
  return el;
};
const has = (sel: string) => host.querySelector(sel) !== null;
const field = (name: string) => $(`[data-cms-field="${name}"]`);
const type = (el: HTMLElement, value: string) => act(() => {
  const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement : el.tagName === "SELECT" ? HTMLSelectElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
});
const choose = (el: HTMLElement, text: string) => type(el, [...(el as HTMLSelectElement).options].find((o) => o.textContent === text)!.value);
const click = (el: HTMLElement) => act(() => el.click());
const button = (text: string) => { const b = [...host.querySelectorAll("button")].find((x) => x.textContent === text || x.getAttribute("aria-label") === text); if (!b) throw new Error(`no button ${text}`); return b; };
const select = (id: string) => act(() => { host.querySelector(`[data-cms="${id}"]`)!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });

/** An uncontrolled Editor; `props()` reads the node as last reported. */
function editor(doc: PageDoc, id: string, extra: Partial<EditorProps> = {}) {
  let latest = doc;
  const ops: PageOp[] = [];
  show(<Editor defaultValue={doc} onChange={(d) => { latest = d; }} onOp={(op) => ops.push(op)} {...extra} />);
  select(id);
  return { props: (n = id) => latest.nodes[n]!.props as Record<string, Json>, ops };
}

/** An Editor whose document a server owns; `accept` applies what was proposed, `server` is another writer. */
function shared(doc: PageDoc, id: string, extra: Partial<EditorProps> = {}) {
  vi.useFakeTimers();
  let value = doc;
  const ops: PageOp[] = [];
  const draw = () => show(<Editor value={value} onOp={(op) => ops.push(op)} {...extra} />);
  draw();
  select(id);
  return {
    ops,
    props: () => value.nodes[id]!.props as Record<string, Json>,
    wait: (ms = 300) => act(() => { vi.advanceTimersByTime(ms); }),
    accept: () => { value = reduce(value, ops[ops.length - 1]!); draw(); },
    server: (op: PageOp) => { value = reduce(value, op); draw(); },
  };
}

const TABLE = { columns: [{ key: "region", label: "Region" }, { key: "sales", label: BIND, format: "currency" }, { key: "due", format: "date" }], rows: { $bind: "sales.rows" } };

describe.each(["Inspector", "NodeInspector"])("%s", (which) => {
  const inspect = (doc: PageDoc, fields?: InspectorFieldsOptions, islands?: Parameters<typeof Inspector>[0]["islands"]) => {
    const patches: Record<string, unknown>[] = [];
    const id = Object.keys(doc.nodes)[0]!;
    const session = new FieldSession();
    let current = doc;
    const draw = () => show(which === "Inspector"
      ? <Inspector doc={current} selection={id} fields={fields} islands={islands} apply={(op) => put((op as { patch: Record<string, unknown> }).patch)} />
      : <NodeInspector node={current.nodes[id]!} session={session} fields={fields} islands={islands} transform={{}} measured={{ w: 1, h: 1 }} onProps={put} onStyle={vi.fn()} onTransform={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />);
    const put = (patch: Record<string, unknown>) => { patches.push(patch); current = reduce(current, { t: "set_node_props", id, patch }); draw(); };
    draw();
    return patches;
  };

  it.each<[string, Record<string, unknown>, string, string, Record<string, unknown>]>([
    ["heading", { content: "A" }, "content", "B", { content: "B" }],
    ["link", { content: "A", href: "/a" }, "href", "https://example.com", { href: "https://example.com" }],
    ["button", { label: "A", href: "/a" }, "label", "Go", { label: "Go" }],
    ["callout", { content: "A" }, "content", "B", { content: "B" }],
    ["list", { items: ["a", "b"] }, "items[1]", "c", { items: ["a", "c"] }],
    ["kpi", { value: 1 }, "value", "12.5", { value: 12.5 }],
    ["chart", { categories: ["a"], series: [{ name: "s", data: [1, null] }] }, "categories[0]", "Jan", { categories: ["Jan"] }],
  ])("%s: an edit is one prop's new value", (t, props, name, text, patch) => {
    const patches = inspect(page(["n", t, props]));
    type(field(name), text);
    expect(patches).toEqual([patch]);
  });

  it("edits a choice, a switch and a number inside a group", () => {
    const patches = inspect(page(["n", "table", { columns: [{ key: "a" }], rows: [], sort: { key: "a" } }]));
    choose(field("sort.dir"), "Desc");
    click(field("totals"));
    expect(patches).toEqual([{ sort: { key: "a", dir: "desc" } }, { totals: true }]);
  });

  it("covers a nested list: a chart series' numbers, null included", () => {
    const patches = inspect(page(["n", "chart", { categories: ["a", "b"], series: [{ name: "s", data: [1, 2] }] }]));
    click($('[data-cms-item="series[0]"] [data-cms-act="open"]'));
    expect(has('[data-cms-list][data-cms-field="series[0].data"]')).toBe(true);
    type(field("series[0].data[1]"), "9");
    expect(patches).toEqual([{ series: [{ name: "s", data: [1, 9] }] }]);
    type(field("series[0].data[1]"), "");
    expect(patches[1]).toEqual({ series: [{ name: "s", data: [1, null] }] });
  });

  it("refuses what the description disallows, says why, and applies the corrected value", () => {
    const patches = inspect(page(["n", "leaderboard", { rows: [], limit: 5 }]));
    type(field("limit"), "500");
    expect(patches).toEqual([]);
    expect(field("limit").value).toBe("500");
    expect(field("limit").getAttribute("aria-invalid")).toBe("true");
    const note = document.getElementById(field("limit").getAttribute("aria-describedby")!.split(" ").pop()!)!;
    expect(note.textContent).toContain("it must be 100 or less.");
    expect(field("limit").max).toBe("100");
    type(field("limit"), "50");
    expect(patches).toEqual([{ limit: 50 }]);
    expect(has("[data-cms-refused]")).toBe(false);
  });

  it("refuses a link the renderer would drop", () => {
    const patches = inspect(page(["n", "button", { label: "A", href: "/a" }]));
    type(field("href"), "java\tscript:alert(1)");
    expect(patches).toEqual([]);
    expect(host.textContent).toContain("this link is not allowed");
  });

  it("shows a stored value that breaks a rule and leaves it alone while others change", () => {
    const patches = inspect(page(["n", "button", { label: "A", href: "javascript:alert(1)", variant: "huge" }]));
    expect(field("href").value).toBe("javascript:alert(1)");
    expect(has('[data-cms-stored-problem="href"]')).toBe(true);
    expect((field("variant") as unknown as HTMLSelectElement).selectedOptions[0]!.textContent).toBe("huge (current)");
    type(field("label"), "B");
    expect(patches).toEqual([{ label: "B" }]);
  });

  it("shows where a bound value comes from, and only the replace action changes it", () => {
    const patches = inspect(page(["n", "kpi", { label: "Total", value: BIND }]));
    expect($('[data-cms-bound="sales.total"]').textContent).toContain("From data: sales.total");
    expect(has('input[data-cms-field="value"]')).toBe(false);
    type(field("label"), "Sum");
    expect(patches).toEqual([{ label: "Sum" }]);
    click($('[data-cms-replace="value"]'));
    click($("[data-cms-replace-confirm]"));
    expect(host.textContent).toContain(INSPECTOR_FIELD_LABELS.replaceEmpty);
    type(field("value.new"), "4");
    type(field("value.new"), "42");
    expect(patches).toHaveLength(1);
    click($("[data-cms-replace-confirm]"));
    expect(patches[1]).toEqual({ value: 42 });
    expect($('[data-cms-fixed="value"]').textContent).toBe("Fixed value (was from data)");
  });

  it("can be turned off, limited to some types, and shown without the JSON field", () => {
    const table = page(["n", "table", TABLE]);
    inspect(table, { generated: false });
    expect(has("[data-cms-fields]")).toBe(false);
    inspect(table, { generated: ["heading"] });
    expect(has("[data-cms-fields]")).toBe(false);
    inspect(table, { generated: ["table"] });
    expect(has("[data-cms-fields]")).toBe(true);
    const chart = page(["e", "echart", { title: "T", summary: "S", option: {} }]);
    inspect(chart, { json: false });
    expect(has('[data-cms-field="option"]')).toBe(false);
    expect(has('[data-cms-field="title"]')).toBe(true);
    inspect(chart);
    expect(has('[data-cms-field="option"]')).toBe(true);
  });

  it("builds fields for a host's own island and every kit island", () => {
    const islands = registerIslands(defaultIslands, {
      "shop:Offer": defineIsland({ description: "An offer", component: () => null, props: { type: "object", required: ["name"], properties: { name: { type: "string", maxLength: 5 }, tier: { enum: ["a", "b"] } } } }),
    });
    const patches = inspect(page(["n", "shop:Offer", { name: "One" }]), undefined, islands);
    type(field("name"), "Too long");
    choose(field("tier"), "B");
    expect(patches).toEqual([{ tier: "b" }]);
    for (const [t, d] of Object.entries(KIT_ISLAND_CATALOGUE.types)) {
      inspect(page(["n", t, d.example!]), undefined, KIT_ISLAND_CATALOGUE.types);
      const names = Object.keys((d.props.properties ?? {}) as object);
      if (names.length === 0) continue;
      const taken = ["background", "color", "fontSize", "padding", "opacity"];
      for (const n of names) expect(has(`[data-cms-fields] [data-cms-field="${taken.includes(n) ? `props.${n}` : n}"]`), `${t}.${n}`).toBe(true);
      expect(has("[data-cms-stored-problem]"), `${t}: its own example is accepted`).toBe(false);
    }
  }, 60000);

  it("every control has a name, a unique id and no nested interactive element", () => {
    for (const [t, props] of [["table", TABLE], ["chart", { categories: ["a"], series: [{ name: "s", data: [1] }] }], ["button", { label: "a", href: "/" }], ["echart", { title: "t", summary: "s", option: { dataset: { source: { $bind: "x.y" } } } }]] as const) {
      inspect(page(["n", t, props]));
      host.querySelectorAll<HTMLElement>('[data-cms-act="open"][aria-expanded="false"]').forEach((b) => click(b));
      const group = $("[data-cms-fields]");
      for (const c of group.querySelectorAll<HTMLElement>("input, select, textarea, button, [role=group]")) {
        const labels = (c as HTMLInputElement).labels;
        const by = c.getAttribute("aria-labelledby");
        const name = c.getAttribute("aria-label") ?? (by ? document.getElementById(by)?.textContent : null) ?? (labels?.length ? labels[0]!.textContent : null) ?? c.textContent;
        expect(name?.trim(), c.outerHTML.slice(0, 200)).toBeTruthy();
      }
      const ids = [...host.querySelectorAll("[id]")].map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const e of group.querySelectorAll("[aria-describedby], [aria-controls]")) for (const id of `${e.getAttribute("aria-describedby") ?? ""}`.split(" ").filter(Boolean)) expect(document.getElementById(id)).not.toBeNull();
      expect(group.querySelector("button button, button input, label button")).toBeNull();
    }
  });

  it("speaks the host's language", () => {
    inspect(page(["n", "callout", { content: "x" }]), {
      labels: { more: "Weitere Felder", notSetDefault: "Nicht gesetzt (Standard: {value})" },
      describeField: ({ type: t, path }) => (t === "callout" && path === "variant" ? { label: "Art", options: { info: "Hinweis" } } : undefined),
    });
    expect(host.textContent).toContain("Weitere Felder");
    expect(document.querySelector(`label[for="${field("variant").id}"]`)!.textContent).toBe("Art");
    expect(field("variant").textContent).toContain("Nicht gesetzt (Standard: Hinweis)");
    expect(host.textContent).toContain("Content");
  });
});

describe("lists", () => {
  const open = (i: number) => click($(`[data-cms-item="columns[${i}]"] [data-cms-act="open"]`));
  const act2 = (i: number, what: string) => $(`[data-cms-item="columns[${i}]"] [data-cms-act="${what}"]`);

  it("adds, edits, moves and removes by keyboard, and keeps the focus on the item", () => {
    const { props } = editor(page(["t", "table", TABLE]), "t");
    const header = act2(0, "open");
    header.focus();
    act(() => { header.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", altKey: true, bubbles: true, cancelable: true })); });
    expect((props().columns as Json[])).toEqual([TABLE.columns[1], TABLE.columns[0], TABLE.columns[2]]);
    expect(document.activeElement).toBe(act2(1, "open"));
    expect(host.textContent).toContain("Region is now 2 of 3.");
    act2(1, "up").focus();
    click(act2(1, "up"));
    expect(props().columns).toEqual(TABLE.columns);
    expect(document.activeElement).toBe(act2(0, "up"));
    expect(act2(0, "up").getAttribute("aria-disabled")).toBe("true");
    expect(act2(0, "up").hasAttribute("disabled")).toBe(false);
    click(act2(0, "up"));
    expect(props().columns).toEqual(TABLE.columns);

    click($('[data-cms-add-item="columns"]'));
    expect((props().columns as Json[])[3]).toEqual({ key: "" });
    expect(document.activeElement).toBe(field("columns[3].key"));
    type(field("columns[3].key"), "notes");
    expect((props().columns as Json[])[3]).toEqual({ key: "notes" });
    click(act2(3, "remove"));
    expect(props().columns).toEqual(TABLE.columns);
    expect(document.activeElement).toBe(act2(2, "remove"));
  });

  it("moves a binding with its item, and says so before removing it; undo brings all of it back", () => {
    const { props } = editor(page(["t", "table", TABLE]), "t");
    click(act2(1, "up"));
    expect((props().columns as Json[])[0]).toEqual(TABLE.columns[1]);
    const before = props().columns;
    click(act2(0, "remove"));
    expect(props().columns).toEqual(before);
    expect($("[role=alert]").textContent).toContain("reads from data: sales.total");
    click($("[data-cms-remove-confirm]"));
    expect((props().columns as Json[]).map((c) => (c as { key: string }).key)).toEqual(["region", "due"]);
    expect(host.textContent).toContain("Undo brings it back.");
    click(button("Undo"));
    expect(props().columns).toEqual(before);
  });

  it("clears an optional part of an item by taking it away", () => {
    const { props } = editor(page(["t", "table", TABLE]), "t");
    open(1);
    choose(field("columns[1].format"), "Not set");
    expect((props().columns as Json[])[1]).toEqual({ key: "sales", label: BIND });
  });

  it("replaces a binding inside an item, and the mark follows the item", () => {
    const { props } = editor(page(["t", "table", TABLE]), "t");
    open(1);
    click($('[data-cms-replace="columns[1].label"]'));
    type(field("columns[1].label.new"), "Sales");
    click($("[data-cms-replace-confirm]"));
    expect((props().columns as Json[])[1]).toEqual({ key: "sales", label: "Sales", format: "currency" });
    click(act2(1, "up"));
    expect($('[data-cms-item="columns[0]"]').textContent).toContain("Fixed value (was from data)");
    click(button("Undo"));
    click(button("Undo"));
    expect((props().columns as Json[])[1]).toEqual(TABLE.columns[1]);
    expect(has("[data-cms-fixed]")).toBe(false);
  });

  it("keeps the item a person is typing in under their hands when the list changes around it", () => {
    const doc = page(["t", "table", TABLE]);
    let current = doc;
    const draw = () => show(<Inspector doc={current} selection="t" apply={(op) => { current = reduce(current, op); draw(); }} />);
    draw();
    open(0);
    const input = field("columns[0].label");
    input.focus();
    current = reduce(current, { t: "set_node_props", id: "t", patch: { columns: [{ key: "new" }, ...TABLE.columns] } });
    draw();
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute("data-cms-field")).toBe("columns[1].label");
    type(input, "Area");
    expect(current.nodes.t!.props.columns).toEqual([{ key: "new" }, { key: "region", label: "Area" }, ...TABLE.columns.slice(1)]);
  });
});

describe("a document another writer also changes", () => {
  it("puts a pending item edit on its own item after an agent inserts one before it", () => {
    const s = shared(page(["t", "table", TABLE]), "t");
    click($('[data-cms-item="columns[0]"] [data-cms-act="open"]'));
    type(field("columns[0].label"), "Area");
    s.server({ t: "set_node_props", id: "t", patch: { columns: [{ key: "new" }, ...TABLE.columns] } });
    expect(has("[data-cms-draft-conflict]")).toBe(false);
    s.wait();
    expect(s.ops).toEqual([{ t: "set_node_props", id: "t", patch: { columns: [{ key: "new" }, { key: "region", label: "Area" }, ...TABLE.columns.slice(1)] } }]);
    s.accept();
    expect(field("columns[1].label").value).toBe("Area");
  });

  it("asks instead of guessing when the item was replaced", () => {
    const s = shared(page(["t", "table", { columns: [{ key: "a", label: "" }], rows: [] }]), "t");
    click($('[data-cms-item="columns[0]"] [data-cms-act="open"]'));
    type(field("columns[0].label"), "Mine");
    s.server({ t: "set_node_props", id: "t", patch: { columns: [{ key: "z", label: "" }] } });
    s.wait();
    expect(s.ops).toEqual([]);
    expect($("[data-cms-draft-conflict]").textContent).toContain("Your draft is retained");
    expect($("[data-cms-retained-draft]").textContent).toContain("Mine");
  });

  it("keeps an agent's insert when the save raced it and the person keeps their draft", () => {
    const s = shared(page(["t", "table", TABLE]), "t");
    click($('[data-cms-item="columns[0]"] [data-cms-act="open"]'));
    type(field("columns[0].label"), "Area");
    s.wait();
    expect(s.ops).toHaveLength(1);
    s.server({ t: "set_node_props", id: "t", patch: { columns: [{ key: "new" }, ...TABLE.columns] } });
    click(button("Keep draft"));
    s.wait();
    expect(s.ops[1]).toEqual({ t: "set_node_props", id: "t", patch: { columns: [{ key: "new" }, { key: "region", label: "Area" }, ...TABLE.columns.slice(1)] } });
  });

  it("moves an item right after typing in it, without losing either edit", () => {
    const s = shared(page(["t", "table", TABLE]), "t");
    click($('[data-cms-item="columns[0]"] [data-cms-act="open"]'));
    const input = field("columns[0].label");
    act(() => input.focus());
    type(input, "Area");
    act(() => input.blur());
    expect(s.ops).toHaveLength(1);
    click($('[data-cms-item="columns[0]"] [data-cms-act="down"]'));
    s.accept();
    s.wait();
    s.accept();
    expect((s.props().columns as Json[]).slice(0, 2)).toEqual([TABLE.columns[1], { key: "region", label: "Area" }]);
  });

  it("does not replace a binding that changed while the new value was being prepared", () => {
    const s = shared(page(["k", "kpi", { value: BIND }]), "k");
    click($('[data-cms-replace="value"]'));
    type(field("value.new"), "5");
    s.server({ t: "set_node_props", id: "k", patch: { value: { $bind: "other.path" } } });
    expect(has("[data-cms-replace-confirm]")).toBe(false);
    expect(host.textContent).toContain(INSPECTOR_FIELD_LABELS.changedMeanwhile);
    expect(s.ops).toEqual([]);
  });
});

describe("the JSON field", () => {
  const OPTION = { dataset: { source: BIND }, xAxis: { type: "category" }, yAxis: {}, series: [{ type: "bar" }] };
  const chart = () => page(["e", "echart", { title: "T", summary: "S", option: OPTION }], ["h", "heading", { content: "Other" }]);
  const apply = (name = "option") => click($(`[data-cms-apply="${name}"]`));

  it("applies valid JSON on demand only", () => {
    const { props, ops } = editor(chart(), "e");
    type(field("option"), JSON.stringify({ ...OPTION, series: [{ type: "line" }] }));
    expect(ops).toEqual([]);
    apply();
    expect(props().option).toEqual({ ...OPTION, series: [{ type: "line" }] });
    expect(ops).toHaveLength(1);
  });

  it.each<[string, string, string]>([
    ["text that is not JSON", "{", "not valid JSON"],
    ["an option the chart refuses", JSON.stringify({ ...OPTION, tooltip: { formatter: "function(){}" } }), "not allowed here"],
    ["a removed binding", JSON.stringify({ ...OPTION, dataset: { source: [] } }), "dataset.source: this value comes from data"],
    ["a binding with only its path left", JSON.stringify({ ...OPTION, dataset: { source: { $bind: BIND.$bind } } }), "comes from data"],
  ])("refuses %s", (_n, text, why) => {
    const { ops } = editor(chart(), "e");
    type(field("option"), text);
    apply();
    expect(ops).toEqual([]);
    expect($('[data-cms-refused="option"]').textContent).toContain(why);
    expect(field("option").value).toBe(text);
  });

  it("refuses what the description disallows, naming the place", () => {
    const { ops } = editor(page(["t", "table", { columns: [{ key: "a" }], rows: [] }]), "t");
    type(field("rows"), '[{"a": 1}, 2]');
    apply("rows");
    expect(ops).toEqual([]);
    expect($('[data-cms-refused="rows"]').textContent).toContain("[1]: it must be object.");
  });

  it("refuses a javascript: link at any depth", () => {
    const islands = registerIslands(defaultIslands, { "shop:Menu": defineIsland({ description: "m", component: () => null, props: { type: "object", properties: { tree: { type: "object" } } } }) });
    const { ops, props } = editor(page(["m", "shop:Menu", { tree: {} }]), "m", { islands });
    type(field("tree"), JSON.stringify({ items: [{ href: "javascript:alert(1)" }] }));
    apply("tree");
    expect(ops).toEqual([]);
    expect($('[data-cms-refused="tree"]').textContent).toContain("items[0].href: this link is not allowed");
    type(field("tree"), JSON.stringify({ items: [{ href: "/ok" }] }));
    apply("tree");
    expect(props().tree).toEqual({ items: [{ href: "/ok" }] });
  });

  it("replaces a binding inside JSON through its own action, and undo restores all of it", () => {
    const { props } = editor(chart(), "e");
    click($('[data-cms-replace="option.dataset.source"]'));
    type(field("option.dataset.source.new"), "[[1, 2]]");
    click($('[data-cms-apply="option.dataset.source.new"]'));
    expect(props().option).toEqual({ ...OPTION, dataset: { source: [[1, 2]] } });
    expect(has('[data-cms-fixed="dataset.source"]')).toBe(true);
    click(button("Undo"));
    expect(props().option).toEqual(OPTION);
    expect(has('[data-cms-fixed="dataset.source"]')).toBe(false);
  });

  it("keeps unfinished text when the selection moves, says where it is, and gives it back", () => {
    editor(chart(), "e");
    type(field("option"), '{ "half": ');
    select("h");
    expect($("[data-cms-held]").textContent).toContain('{ "half": ');
    expect($("[data-cms-held]").textContent).toContain("e / Option");
    select("e");
    expect(field("option").value).toBe('{ "half": ');
    expect(has("[data-cms-held]")).toBe(false);
  });

  it("keeps unfinished text when another change arrives, and makes the person choose", () => {
    const s = shared(chart(), "e");
    const mine = JSON.stringify({ ...OPTION, color: ["red"] });
    type(field("option"), mine);
    s.server({ t: "set_node_props", id: "e", patch: { option: { ...OPTION, animation: false } } });
    expect(field("option").value).toBe(mine);
    expect(has("[data-cms-changed-meanwhile]")).toBe(true);
    expect(has('[data-cms-apply="option"]')).toBe(false);
    click(button("Keep my text"));
    apply();
    s.wait();
    expect(s.ops).toEqual([{ t: "set_node_props", id: "e", patch: { option: JSON.parse(mine) } }]);
  });

  it("keeps the text of a removed element where it can be copied", () => {
    const s = shared(chart(), "e");
    type(field("option"), "{ half");
    s.server({ t: "remove_node", id: "e" });
    expect($("[data-cms-held]").textContent).toContain("{ half");
  });
});

describe("undo and bindings", () => {
  it("one undo restores the whole binding, not only its path", () => {
    const { props } = editor(page(["k", "kpi", { value: BIND }]), "k");
    click($('[data-cms-replace="value"]'));
    type(field("value.new"), "1");
    type(field("value.new"), "12");
    click($("[data-cms-replace-confirm]"));
    expect(props().value).toBe(12);
    click(button("Undo"));
    expect(props().value).toEqual(BIND);
    expect(has("[data-cms-fixed]")).toBe(false);
  });
});

describe("handles", () => {
  it("keeps the style fields' handles when a prop has the same name", () => {
    editor(page(["n", "react-fancy:Badge", { label: "x" }]), "n", { islands: { ...defaultIslands, "react-fancy:Badge": { ...KIT_ISLAND_CATALOGUE.types["react-fancy:Badge"]!, component: () => null } } });
    expect(host.querySelectorAll('[data-cms-field="color"]')).toHaveLength(1);
    expect(has('[data-cms-fields] [data-cms-field="props.color"]')).toBe(true);
    expect(document.querySelector(`label[for="${field("color").id}"]`)!.textContent).toBe("Text color");
  });
});

describe("the canvas", () => {
  it("draws an island the host registered", () => {
    const islands = registerIslands(defaultIslands, { "shop:Offer": defineIsland({ description: "An offer", component: ({ props }) => <b data-offer="">{String(props.name)}</b>, props: { type: "object", properties: { name: { type: "string" } } } }) });
    editor(page(["o", "shop:Offer", { name: "One" }]), "o", { islands });
    expect($("[data-offer]").textContent).toBe("One");
    type(field("name"), "Two");
    expect($("[data-offer]").textContent).toBe("Two");
  });
});

describe("EditablePage", () => {
  const start = (doc: PageDoc, id: string) => {
    show(<EditablePage doc={doc} pinned={false} />);
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", ctrlKey: true, shiftKey: true })); });
    click(button("Edit"));
    act(() => { host.querySelector(`[data-cms="${id}"]`)!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  };

  it("edits a described element in its panel without taking the focus away", () => {
    start(page(["h", "heading", { content: "Hello", level: 2 }]), "h");
    const input = field("content");
    act(() => input.focus());
    type(input, "Hello you");
    expect(document.activeElement).toBe(input);
    expect(host.querySelector('[data-cms="h"]')!.textContent).toBe("Hello you");
    choose(field("level"), "3");
    expect(host.querySelector('[data-cms="h"]')!.tagName).toBe("H3");
  });

  it("does not type over bound text on the page", () => {
    start(page(["h", "heading", { content: { $bind: "a.b" }, level: 2 }]), "h");
    const el = host.querySelector<HTMLElement>('[data-cms="h"]')!;
    expect(el.hasAttribute("contenteditable")).toBe(false);
    act(() => { el.dispatchEvent(new FocusEvent("blur")); });
    expect($("[data-cms-bound]").getAttribute("data-cms-bound")).toBe("a.b");
  });

  it("says to type on the page only where that works", () => {
    start(page(["t", "text", { content: "Hello" }]), "t");
    expect(host.textContent).toContain("directly on the page");
    act(() => root.unmount());
    root = createRoot(host);
    start(page(["t", "text", { content: { $bind: "a.b" } }]), "t");
    expect(host.textContent).not.toContain("directly on the page");
    expect($('[placeholder^="data path"]').value).toBe("a.b");
  });

  it("keeps the rest of a binding when its path is edited in the plain property list", () => {
    const sent: Json[] = [];
    show(<NodeInspector node={page(["i", "image", { alt: BIND }]).nodes.i!} transform={{}} measured={{ w: 1, h: 1 }} onProps={(p) => sent.push(p as Json)} onStyle={vi.fn()} onTransform={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />);
    type($('[placeholder^="data path"]'), "sales.name");
    expect(sent).toEqual([{ alt: { ...BIND, $bind: "sales.name" } }]);
  });

  it("Delete and arrows on a panel button do not reach the page", () => {
    start(page(["l", "list", { items: ["a", "b"] }]), "l");
    act(() => { $('[data-cms-act="down"]').dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true })); });
    expect(has('[data-cms="l"]')).toBe(true);
  });

  it("can still connect a value to a data path", () => {
    start(page(["b", "button", { label: "Go", href: "/a" }]), "b");
    click($('[data-cms-bind="href"]'));
    type($('[aria-label="Data path for Link"]'), "item.url");
    click(button("Connect"));
    expect($('[data-cms-bound="item.url"]')).toBeTruthy();
  });

  it("keeps unfinished JSON while its panel is closed", () => {
    start(page(["t", "table", { columns: [{ key: "a" }], rows: [] }]), "t");
    type(field("rows"), "[{");
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(has('[data-cms-field="rows"]')).toBe(false);
    act(() => { host.querySelector('[data-cms="t"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(field("rows").value).toBe("[{");
  });
});
