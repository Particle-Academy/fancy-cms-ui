/**
 * Reading a description: what kind of field a JSON Schema asks for, and
 * whether a value keeps its rules.
 *
 * The checker covers type, enum, const, anyOf, oneOf, allOf, properties,
 * required, additionalProperties, items, prefixItems, minItems, maxItems,
 * minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf, pattern,
 * minLength, maxLength and `$ref: "#/$defs/..."`. A keyword outside that list
 * is not checked here.
 */
import { isBinding, type Json } from "../../document/types";
import { hasOwn } from "../../document/own";
import type { JsonSchema } from "../../islands/catalogue";
import { canonical, isObject, same, type JsonObject, type Path, type Value } from "./values";

type Defs = { [key: string]: Json };
const BINDING_REF = "#/$defs/Binding";

export type ProblemCode =
  | "type" | "enum" | "minimum" | "maximum" | "moreThan" | "lessThan" | "multipleOf" | "pattern" | "minLength" | "maxLength"
  | "minItems" | "maxItems" | "required" | "unknown" | "noBinding" | "link" | "option" | "lostBinding" | "json" | "empty";

/** Why a value is refused. `limit` is the number, pattern or list the rule names. */
export interface Problem {
  code: ProblemCode;
  path: Path;
  limit?: string;
}

function deref(schema: Json | undefined, defs: Defs): JsonSchema | null {
  let s = schema;
  for (let i = 0; i < 9; i++) {
    if (!isObject(s)) return null;
    const ref = s.$ref;
    if (typeof ref !== "string") return s;
    const name = ref.startsWith("#/$defs/") ? ref.slice(8) : "";
    s = hasOwn(defs, name) ? defs[name] : undefined;
  }
  return null;
}

const typesOf = (s: JsonSchema): string[] => (Array.isArray(s.type) ? (s.type as string[]) : typeof s.type === "string" ? [s.type] : []);

function hasType(type: string, v: unknown): boolean {
  switch (type) {
    case "null": return v === null;
    case "array": return Array.isArray(v);
    case "object": return isObject(v);
    case "integer": return typeof v === "number" && Number.isInteger(v);
    case "number": return typeof v === "number" && Number.isFinite(v);
    default: return typeof v === type;
  }
}

/** A pattern this engine cannot read refuses nothing. */
function matches(pattern: string, value: string): boolean {
  try {
    return new RegExp(pattern).test(value);
  } catch {
    return true;
  }
}

const list = (values: readonly Json[]): string => values.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join(", ");
const num = (v: unknown): v is number => typeof v === "number";

/**
 * The first rule `value` breaks, or null. A binding passes where the
 * description takes one, and wherever it is one of `known`: a binding the page
 * already holds is never a mistake of the person editing around it.
 */
export function problemIn(value: Value, schema: Json | undefined, defs: Defs, known: ReadonlySet<string> = new Set(), path: Path = []): Problem | null {
  if (isBinding(value) && known.has(canonical(value))) return null;
  const s = deref(schema, defs);
  if (!s) return null;
  const variants = (s.anyOf ?? s.oneOf) as Json[] | undefined;
  if (Array.isArray(variants)) {
    let first: Problem | null = null;
    let depth = -1;
    for (const v of variants) {
      const p = problemIn(value, v, defs, known, path);
      if (!p) return null;
      // Report the branch that got furthest: it is the one the value was meant for.
      const isBindingRule = isObject(v) && v.$ref === BINDING_REF;
      const reach = isBindingRule ? -1 : p.path.length * 2 + (p.code === "type" ? 0 : 1);
      if (!first || reach > depth) {
        first = p;
        depth = reach;
      }
    }
    return first;
  }
  if (Array.isArray(s.allOf)) {
    for (const part of s.allOf) {
      const p = problemIn(value, part, defs, known, path);
      if (p) return p;
    }
  }
  const fail = (code: ProblemCode, limit?: unknown, at: Path = path): Problem => ({ code, path: at, ...(limit === undefined ? {} : { limit: String(limit) }) });
  if (value === undefined) return fail("empty");
  const isBindingSchema = isObject(s.properties) && Array.isArray(s.required) && s.required.length === 1 && s.required[0] === "$bind";
  if (isObject(value) && hasOwn(value, "$bind") && !isBindingSchema) {
    // An open schema (no type, no properties) takes any well-formed binding.
    if (isBinding(value) && typesOf(s).length === 0 && s.enum === undefined && s.const === undefined) return null;
    return fail("noBinding");
  }
  if (Array.isArray(s.enum) && !s.enum.some((e) => same(e, value))) return fail("enum", list(s.enum));
  if (s.const !== undefined && !same(s.const, value)) return fail("enum", list([s.const]));
  const types = typesOf(s);
  if (types.length > 0 && !types.some((t) => hasType(t, value))) return fail("type", types.join(", "));
  if (typeof value === "number") {
    if (num(s.minimum) && value < s.minimum) return fail("minimum", s.minimum);
    if (num(s.maximum) && value > s.maximum) return fail("maximum", s.maximum);
    if (num(s.exclusiveMinimum) && value <= s.exclusiveMinimum) return fail("moreThan", s.exclusiveMinimum);
    if (num(s.exclusiveMaximum) && value >= s.exclusiveMaximum) return fail("lessThan", s.exclusiveMaximum);
    if (num(s.multipleOf) && s.multipleOf > 0 && Math.abs(value / s.multipleOf - Math.round(value / s.multipleOf)) > 1e-9) return fail("multipleOf", s.multipleOf);
  }
  if (typeof value === "string") {
    if (num(s.minLength) && [...value].length < s.minLength) return fail("minLength", s.minLength);
    if (num(s.maxLength) && [...value].length > s.maxLength) return fail("maxLength", s.maxLength);
    if (typeof s.pattern === "string" && !matches(s.pattern, value)) return fail("pattern", s.pattern);
  }
  if (Array.isArray(value)) {
    if (num(s.minItems) && value.length < s.minItems) return fail("minItems", s.minItems);
    if (num(s.maxItems) && value.length > s.maxItems) return fail("maxItems", s.maxItems);
    const prefix = Array.isArray(s.prefixItems) ? s.prefixItems : [];
    for (let i = 0; i < value.length; i++) {
      const p = problemIn(value[i], prefix[i] ?? s.items, defs, known, [...path, i]);
      if (p) return p;
    }
  }
  if (isObject(value)) {
    const props = isObject(s.properties) ? s.properties : {};
    for (const r of Array.isArray(s.required) ? (s.required as string[]) : []) if (!hasOwn(value, r)) return fail("required", r);
    for (const k of Object.keys(value)) {
      if (hasOwn(props, k)) {
        const p = problemIn(value[k], props[k], defs, known, [...path, k]);
        if (p) return p;
      } else if (s.additionalProperties === false) return fail("unknown", k, [...path, k]);
      else if (isObject(s.additionalProperties)) {
        const p = problemIn(value[k], s.additionalProperties, defs, known, [...path, k]);
        if (p) return p;
      }
    }
  }
  return null;
}

// ── what kind of field ───────────────────────────────────────────────────────

interface Base {
  /** The schema a value of this field is checked against. */
  schema: JsonSchema;
  /** The description takes `{ $bind }` here. */
  bindable: boolean;
  nullable: boolean;
  /** The schema's own `title`: the field's name in words. */
  title?: string;
  hint?: string;
  default?: Json;
}
export type FieldModel = Base &
  (
    | { kind: "text"; /** Which JSON types the typed text may become. */ accepts: readonly ("string" | "number")[] }
    | { kind: "number"; integer: boolean; min?: number; max?: number }
    | { kind: "select"; options: readonly Json[] }
    | { kind: "switch" }
    | { kind: "object"; fields: readonly FieldDef[] }
    /** `item` for objects or simple values; `scalar` when an item may be either. */
    | { kind: "list"; item: FieldModel; scalar?: FieldModel }
    | { kind: "json" }
  );
export interface FieldDef {
  name: string;
  required: boolean;
  model: FieldModel;
}
export type FieldKind = FieldModel["kind"];

const SIMPLE = new Set<FieldKind>(["text", "number", "select", "switch"]);
const MAX_LISTS = 2;

/** The branches of a schema, with its binding and null alternatives taken out. */
function branches(schema: Json | undefined, defs: Defs): { rest: JsonSchema[]; bindable: boolean; nullable: boolean; hint?: string; default?: Json } {
  const out: ReturnType<typeof branches> = { rest: [], bindable: false, nullable: false };
  const walk = (x: Json | undefined, depth: number) => {
    if (isObject(x)) {
      if (x.$ref === BINDING_REF) {
        out.bindable = true;
        return;
      }
      if (typeof x.description === "string") out.hint ??= x.description;
      if (x.default !== undefined) out.default ??= x.default;
    }
    const s = deref(x, defs);
    if (!s || depth > 8) return;
    if (out.hint === undefined && typeof s.description === "string") out.hint = s.description;
    if (out.default === undefined && s.default !== undefined) out.default = s.default;
    const variants = s.anyOf ?? s.oneOf;
    if (Array.isArray(variants)) variants.forEach((v) => walk(v, depth + 1));
    else if (s.type === "null") out.nullable = true;
    else if (Array.isArray(s.type) && s.type.includes("null")) {
      out.nullable = true;
      out.rest.push({ ...s, type: s.type.filter((t) => t !== "null") });
    } else out.rest.push(s);
  };
  walk(schema, 0);
  return out;
}

/** The field a schema asks for. Anything without a simple control is `json`. */
export function fieldModel(schema: Json | undefined, defs: Defs, lists = 0, objects = 0): FieldModel {
  const b = branches(schema, defs);
  const base: Base = {
    schema: isObject(schema) ? schema : {},
    bindable: b.bindable,
    nullable: b.nullable,
    ...(isObject(schema) && typeof schema.title === "string" ? { title: schema.title } : {}),
    ...(b.hint === undefined ? {} : { hint: b.hint }),
    ...(b.default === undefined ? {} : { default: b.default }),
  };
  const json: FieldModel = { ...base, kind: "json" };
  const { rest } = b;
  if (rest.length === 0 || rest.some((s) => s.allOf !== undefined)) return json;

  const fixed = (s: JsonSchema) => (Array.isArray(s.enum) ? s.enum : s.const !== undefined ? [s.const] : null);
  const types = new Set(rest.flatMap((s) => (fixed(s) ? fixed(s)!.map((v) => (v === null ? "null" : typeof v)) : typesOf(s).map((t) => (t === "integer" ? "number" : t)))));
  const open = rest.some((s) => !fixed(s) && typesOf(s).length === 0);
  if (open) return json;

  if (rest.every((s) => fixed(s) !== null || (typesOf(s).length === 1 && s.type === "boolean"))) {
    if (rest.every((s) => fixed(s) === null)) return b.nullable ? { ...base, kind: "select", options: [true, false] } : { ...base, kind: "switch" };
    const options = rest.flatMap((s) => fixed(s) ?? [true, false]);
    if (options.some((o) => typeof o === "object" && o !== null)) return json;
    return { ...base, kind: "select", options: options.filter((o, i) => o !== null && options.findIndex((x) => x === o) === i) };
  }
  if ([...types].every((t) => t === "string" || t === "number")) {
    if (types.has("string")) return { ...base, kind: "text", accepts: ["string", "number"].filter((t) => types.has(t)) as ("string" | "number")[] };
    if (rest.length > 1) return { ...base, kind: "number", integer: false };
    const s = rest[0]!;
    const whole = s.type === "integer";
    return { ...base, kind: "number", integer: whole, ...(num(s.minimum) ? { min: s.minimum } : {}), ...(num(s.maximum) ? { max: s.maximum } : {}) };
  }
  if (rest.length > 1) return json;
  const s = rest[0]!;
  if (s.type === "object" && isObject(s.properties) && Object.keys(s.properties).length > 0) {
    if (objects > 1) return json;
    const fields = objectFields(s, defs, lists, objects + 1);
    // Outside a list, a nested group stays a group only when every part is simple.
    if (lists === 0 && !fields.every((f) => SIMPLE.has(f.model.kind))) return json;
    return problemIn(initial(schema, defs) ?? undefined, schema, defs) ? json : { ...base, kind: "object", fields };
  }
  if (s.type === "array" && !Array.isArray(s.prefixItems) && s.items !== undefined && lists < MAX_LISTS) {
    const item = listItem(s.items, defs, lists + 1);
    return item ? { ...base, kind: "list", ...item } : json;
  }
  return json;
}

function listItem(items: Json, defs: Defs, lists: number): { item: FieldModel; scalar?: FieldModel } | null {
  const usable = (m: FieldModel) => (SIMPLE.has(m.kind) || m.kind === "object") && problemIn(initial(m.schema, defs), m.schema, defs) === null;
  const whole = fieldModel(items, defs, lists);
  if (usable(whole)) return { item: whole };
  // An item that is either a simple value or an object: one form for each.
  const { rest } = branches(items, defs);
  const objects = rest.filter((s) => s.type === "object");
  const others = rest.filter((s) => s.type !== "object");
  if (objects.length !== 1 || others.length === 0) return null;
  const item = fieldModel(objects[0], defs, lists);
  const scalar = fieldModel({ anyOf: others }, defs, lists);
  return usable(item) && item.kind === "object" && usable(scalar) ? { item, scalar } : null;
}

/** One field per declared property, in the order the description lists them. */
export function objectFields(schema: JsonSchema, defs: Defs, lists = 0, objects = 0): FieldDef[] {
  const props = isObject(schema.properties) ? schema.properties : {};
  const required = new Set(Array.isArray(schema.required) ? (schema.required as string[]) : []);
  return Object.keys(props).map((name) => ({ name, required: required.has(name), model: fieldModel(props[name], defs, lists, objects) }));
}

/** A first value for a new list item or group: its required parts, as empty as the rules allow. */
export function initial(schema: Json | undefined, defs: Defs): Value {
  const b = branches(schema, defs);
  if (b.default !== undefined) return b.default;
  if (b.nullable) return null;
  const s = b.rest.find((x) => x.type === "object") ?? b.rest[0];
  if (!s) return null;
  if (Array.isArray(s.enum)) return s.enum[0];
  if (s.const !== undefined) return s.const;
  switch (typesOf(s)[0]) {
    case "string": return "";
    case "number":
    case "integer": return num(s.minimum) && s.minimum > 0 ? s.minimum : num(s.maximum) && s.maximum < 0 ? s.maximum : 0;
    case "boolean": return false;
    case "array": return [];
    case "object": {
      const out: JsonObject = {};
      const props = isObject(s.properties) ? s.properties : {};
      for (const r of Array.isArray(s.required) ? (s.required as string[]) : []) {
        const v = initial(props[r], defs);
        if (v !== undefined) out[r] = v;
      }
      return out;
    }
    default: return null;
  }
}
