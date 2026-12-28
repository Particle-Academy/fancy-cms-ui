/**
 * The inspector's descriptions. Each native one is checked against the
 * renderer by what is drawn: every described prop changes the output, and a
 * prop the renderer reads without being described changes nothing.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyDoc, type Json, type PageDoc } from "../src/document/types";
import { RenderNode } from "../src/react/RenderNode";
import { NATIVE_NODE_TYPES, defaultIslands } from "../src/react/islands";
import { KIT_ISLAND_CATALOGUE } from "../src/kit";
import { FIELD_DEFS, NATIVE_DESCRIPTIONS, descriptionOf } from "../src/editor/fields/descriptions";
import { fieldModel, initial, objectFields, problemIn, type FieldModel } from "../src/editor/fields/schema";
import { validate } from "./support/json-schema";

const draw = (type: string, props: Record<string, unknown>, seen?: Set<string>): string => {
  const doc: PageDoc = emptyDoc("d");
  const spied = seen ? new Proxy(props, { get: (o, k) => (typeof k === "string" && seen.add(k), Reflect.get(o, k)) }) : props;
  doc.nodes.n = { id: "n", type, parent: null, order: "a", props: spied as Record<string, Json>, style: { base: {} } };
  return renderToStaticMarkup(<RenderNode doc={doc} id="n" />);
};

/** Two values per prop that must draw differently, on a base where the prop matters. */
const CHANGES: Record<string, Record<string, [Json, Json, Record<string, Json>?]>> = {
  heading: { content: ["A", "B"], level: [1, 3], anchor: ["one", "two"] },
  link: { content: ["A", "B"], href: ["/a", "/b"], anchor: ["one", "two"] },
  button: { label: ["A", "B"], href: ["/a", "/b"], variant: ["primary", "ghost"], content: ["A", "B", { label: "" }], anchor: ["one", "two"] },
  list: { items: [["a"], ["b"]], ordered: [false, true], anchor: ["one", "two"] },
  callout: { content: ["A", "B"], variant: ["info", "danger"], anchor: ["one", "two"] },
};

describe("the native descriptions match the renderer", () => {
  for (const [type, d] of Object.entries(NATIVE_DESCRIPTIONS)) {
    const props = Object.keys(d.props.properties as object);
    it(`${type}: every described prop changes what is drawn`, () => {
      expect(Object.keys(CHANGES[type]!).sort()).toEqual([...props].sort());
      for (const [prop, [a, b, base]] of Object.entries(CHANGES[type]!)) {
        expect(draw(type, { ...d.example, ...base, [prop]: a }), prop).not.toBe(draw(type, { ...d.example, ...base, [prop]: b }));
      }
    });
    it(`${type}: a prop the renderer reads is described, or changes nothing`, () => {
      const seen = new Set<string>();
      draw(type, { ...d.example }, seen);
      draw(type, {}, seen);
      for (const prop of seen) {
        if (props.includes(prop)) continue;
        for (const v of ["main", "x", "2", "true"]) expect(draw(type, { ...d.example, [prop]: v }), prop).toBe(draw(type, { ...d.example }));
      }
    });
    it(`${type}: every choice of a select is one the renderer honours`, () => {
      for (const f of objectFields(d.props, FIELD_DEFS)) {
        if (f.model.kind !== "select") continue;
        const drawn = f.model.options.map((o) => draw(type, { ...d.example, [f.name]: o }));
        expect(new Set(drawn).size, f.name).toBe(f.model.options.length);
      }
    });
    it(`${type}: its example keeps its own rules`, () => {
      expect(validate(d.example, d.props, FIELD_DEFS as never)).toEqual([]);
    });
  }

  it("an anchor the description takes is one the renderer prints, and the other way round", () => {
    const anchor = (NATIVE_DESCRIPTIONS.heading!.props.properties as Record<string, Json>).anchor;
    for (const a of ["pricing", "a-1", "Pricing", "1a", "a b", "a".repeat(64), "a".repeat(65)]) {
      expect(problemIn(a, anchor, FIELD_DEFS) === null, a).toBe(draw("heading", { content: "x", anchor: a }).includes(` id="${a}"`));
    }
  });
});

describe("every element type has a field for what it draws", () => {
  // Types that keep the fields they had, and types that draw nothing of their own.
  const OWN_FIELDS = new Set(["text", "image", "icon"]);
  const NO_CONTENT_FIELDS = new Set(["section", "stack", "grid", "frame", "shape", "card", "divider", "repeater", "richtext", "code"]);
  it("accounts for every native type", () => {
    for (const t of NATIVE_NODE_TYPES) expect([Boolean(NATIVE_DESCRIPTIONS[t]), OWN_FIELDS.has(t), NO_CONTENT_FIELDS.has(t)].filter(Boolean), t).toHaveLength(1);
  });

  const all = { ...KIT_ISLAND_CATALOGUE.types, ...Object.fromEntries(Object.entries(defaultIslands)), ...NATIVE_DESCRIPTIONS };
  it.each(Object.entries(all))("%s", (type, d) => {
    expect(descriptionOf(type, KIT_ISLAND_CATALOGUE.types)).toBeDefined();
    const fields = objectFields(d.props, FIELD_DEFS);
    expect(fields.map((f) => f.name)).toEqual(Object.keys((d.props.properties ?? {}) as object));
    const walk = (m: FieldModel) => {
      if (m.kind === "select") expect(m.options.length).toBeGreaterThan(0);
      if (m.kind === "object") m.fields.forEach((f) => walk(f.model));
      if (m.kind !== "list") return;
      // What "Add item" adds must be allowed.
      for (const item of [m.item, ...(m.scalar ? [m.scalar] : [])]) {
        expect(problemIn(initial(item.schema, FIELD_DEFS), item.schema, FIELD_DEFS)).toBeNull();
        walk(item);
      }
    };
    fields.forEach((f) => walk(f.model));
    // The runtime checker agrees with the test-side one on the example.
    if (d.example) for (const [k, v] of Object.entries(d.example)) expect(problemIn(v, (d.props.properties as Record<string, Json>)[k], FIELD_DEFS), k).toBeNull();
  });

  it("picks the field the description asks for", () => {
    const kinds = (type: string) => Object.fromEntries(objectFields(all[type]!.props, FIELD_DEFS).map((f) => [f.name, f.model.kind]));
    expect(kinds("table")).toMatchObject({ columns: "list", rows: "json", caption: "text", sort: "object", totals: "switch" });
    expect(kinds("chart")).toMatchObject({ kind: "select", title: "text", categories: "list", series: "list", decimals: "number" });
    expect(kinds("echart")).toMatchObject({ option: "json", height: "number" });
    expect(kinds("input")).toMatchObject({ options: "list", default: "json", name: "text" });
    expect(kinds("react-fancy:Tabs")).toMatchObject({ tabs: "list", variant: "select" });
  });
});

describe("the checker", () => {
  const bad = (v: Json, s: Json) => problemIn(v, s, FIELD_DEFS)?.code ?? null;
  it.each<[string, Json, Json, string | null]>([
    ["type", 1, { type: "string" }, "type"],
    ["integer", 1.5, { type: "integer" }, "type"],
    ["enum", "x", { enum: ["a", "b"] }, "enum"],
    ["minimum", 1, { type: "number", minimum: 2 }, "minimum"],
    ["maximum", 3, { type: "number", maximum: 2 }, "maximum"],
    ["exclusiveMinimum", 2, { type: "number", exclusiveMinimum: 2 }, "moreThan"],
    ["exclusiveMaximum", 2, { type: "number", exclusiveMaximum: 2 }, "lessThan"],
    ["multipleOf", 0.3, { type: "number", multipleOf: 0.1 }, null],
    ["multipleOf broken", 0.35, { type: "number", multipleOf: 0.1 }, "multipleOf"],
    ["pattern", "usd", { type: "string", pattern: "^[A-Z]{3}$" }, "pattern"],
    ["minLength", "a", { type: "string", minLength: 2 }, "minLength"],
    ["maxLength", "abc", { type: "string", maxLength: 2 }, "maxLength"],
    ["minItems", [], { type: "array", minItems: 1 }, "minItems"],
    ["maxItems", [1, 2], { type: "array", maxItems: 1 }, "maxItems"],
    ["required", {}, { type: "object", required: ["a"] }, "required"],
    ["additionalProperties", { b: 1 }, { type: "object", properties: {}, additionalProperties: false }, "unknown"],
    ["allOf", 5, { allOf: [{ type: "number" }, { maximum: 4 }] }, "maximum"],
    ["oneOf", 5, { oneOf: [{ type: "string" }, { type: "number" }] }, null],
    ["a binding where none is taken", { $bind: "a.b" }, { type: "object" }, "noBinding"],
    ["a binding where one is", { $bind: "a.b" }, { $ref: "#/$defs/Text" }, null],
    ["a malformed binding", { $bind: 3 }, { $ref: "#/$defs/Text" }, "noBinding"],
  ])("%s", (_name, v, s, code) => expect(bad(v, s)).toBe(code));

  it("a choice of text or number stays one text field that keeps the type", () => {
    expect(fieldModel({ anyOf: [{ enum: ["auto"] }, { type: "number" }] }, FIELD_DEFS)).toMatchObject({ kind: "text", accepts: ["string", "number"] });
  });
});
