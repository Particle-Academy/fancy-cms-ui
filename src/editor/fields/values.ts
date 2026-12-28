/**
 * Pure helpers over prop values: comparing them, telling which item of a
 * changed list is which, merging two edits of one value, and finding the data
 * bindings and links inside a value.
 */
import { isBinding, type Binding, type Json } from "../../document/types";
import { hasOwn } from "../../document/own";
import { safeUrl, URL_KEYS } from "../../kit/sanitize";

export type Value = Json | undefined;
export type JsonObject = { [key: string]: Json };

export function isObject(v: unknown): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** One spelling per value: object keys sorted, `undefined` members dropped. "" for an absent value. */
export function canonical(v: unknown): string {
  if (v === undefined) return "";
  if (Array.isArray(v)) return `[${v.map((x) => canonical(x ?? null)).join(",")}]`;
  if (isObject(v)) {
    const parts: string[] = [];
    for (const k of Object.keys(v).sort()) if (v[k] !== undefined) parts.push(`${JSON.stringify(k)}:${canonical(v[k])}`);
    return `{${parts.join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

export const same = (a: unknown, b: unknown): boolean => a === b || canonical(a) === canonical(b);

// ── which item is which ──────────────────────────────────────────────────────

const STRONG_IDS = ["id", "key", "value"] as const;

/** The value that names a list item, when it has one. A binding or a number never names an item. */
function identity(item: unknown): string | null {
  if (!isObject(item)) return null;
  for (const k of STRONG_IDS) {
    const v = hasOwn(item, k) ? item[k] : undefined;
    if (typeof v === "string" && v !== "") return `${k}:${v}`;
  }
  return null;
}

/** Whether `b` can only be `a` with one property edited in place. Never a guess across two different names. */
function editedInPlace(a: unknown, b: unknown): boolean {
  if (!isObject(a) || !isObject(b)) return false;
  if (identity(a) !== identity(b)) return false;
  let changed = 0;
  let shared = 0;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!same(a[k], b[k])) changed++;
    else if (a[k] !== undefined && a[k] !== "" && a[k] !== null) shared++;
  }
  return changed === 1 && shared > 0;
}

/**
 * For each item of `next`, the index it had in `prev`, or -1 for one that
 * cannot be told apart from a new item. When in doubt the answer is -1: a
 * caller holding an unfinished edit then keeps it instead of putting it on the
 * wrong item.
 */
export function matchItems(prev: readonly unknown[], next: readonly unknown[]): number[] {
  const out = next.map(() => -1);
  const taken = new Set<number>();
  const take = (i: number, j: number) => {
    out[j] = i;
    taken.add(i);
  };
  const group = (items: readonly unknown[], name: (v: unknown) => string | null) => {
    const map = new Map<string, number[]>();
    items.forEach((v, i) => {
      const n = name(v);
      if (n !== null) map.set(n, [...(map.get(n) ?? []), i]);
    });
    return map;
  };
  // Unchanged items. Several equal ones match in order, and only while their number is the same.
  const before = group(prev, canonical);
  for (const [k, js] of group(next, canonical)) {
    const is = before.get(k);
    if (is && is.length === js.length) js.forEach((j, n) => take(is[n]!, j));
  }
  // Items that carry a name of their own, unique on both sides.
  const named = group(prev, identity);
  for (const [k, js] of group(next, identity)) {
    const is = named.get(k);
    if (is?.length === 1 && js.length === 1 && !taken.has(is[0]!) && out[js[0]!] === -1) take(is[0]!, js[0]!);
  }
  if (prev.length === next.length) {
    next.forEach((v, j) => {
      if (out[j] === -1 && !taken.has(j) && editedInPlace(prev[j], v)) take(j, j);
    });
  }
  return out;
}

/**
 * Both edits of one value, or null when they collide. `mine` and `theirs` both
 * started from `base`. An edit inside a list item follows the item, wherever
 * the other side moved it.
 */
export function merge(base: Value, mine: Value, theirs: Value): { value: Value } | null {
  if (same(mine, base) || same(mine, theirs)) return { value: theirs };
  if (same(theirs, base)) return { value: mine };
  if (Array.isArray(base) && Array.isArray(mine) && Array.isArray(theirs)) {
    if (base.length !== mine.length) return null;
    const changed = base.map((_, i) => i).filter((i) => !same(base[i], mine[i]));
    // One changed place is an edit. More could be a move, so each item must still be recognisable where it was.
    if (changed.length > 1) {
      const from = matchItems(base, mine);
      if (from.some((i, j) => i !== j)) return null;
    }
    const at = matchItems(base, theirs);
    const out = [...theirs];
    for (const i of changed) {
      const j = at.indexOf(i);
      if (j < 0) return null;
      const m = merge(base[i], mine[i], theirs[j]);
      if (!m || m.value === undefined) return null;
      out[j] = m.value;
    }
    return { value: out };
  }
  if (isObject(base) && isObject(mine) && isObject(theirs) && !isBinding(base) && !isBinding(mine) && !isBinding(theirs)) {
    const out: JsonObject = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const m = merge(base[k], mine[k], theirs[k]);
      if (!m) return null;
      if (m.value !== undefined) out[k] = m.value;
    }
    return { value: out };
  }
  return null;
}

// ── bindings and links inside a value ────────────────────────────────────────

export type Path = (string | number)[];

/** `columns[0].label` */
export function pathText(path: Path): string {
  return path.reduce<string>((out, p) => (typeof p === "number" ? `${out}[${p}]` : out ? `${out}.${p}` : p), "");
}

/** Every binding inside a value, with where it sits. */
export function bindingsIn(value: unknown, path: Path = []): { path: Path; binding: Binding }[] {
  if (isBinding(value)) return [{ path, binding: value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => bindingsIn(v, [...path, i]));
  if (isObject(value)) return Object.keys(value).flatMap((k) => bindingsIn(value[k], [...path, k]));
  return [];
}

/** `value` with the existing place at `path` set to `next`. */
export function setAt(value: Value, path: Path, next: Json): Value {
  if (path.length === 0) return next;
  const [p, ...rest] = path;
  if (Array.isArray(value)) return value.map((v, i) => (i === p ? setAt(v, rest, next)! : v));
  if (isObject(value)) return { ...value, [String(p)]: setAt(value[String(p)], rest, next)! };
  return value;
}

/**
 * The first binding of `before` that `after` lost, changed or handed to another
 * list item; null when every one is still where it was. List items may move,
 * and take their bindings with them.
 */
export function lostBinding(before: unknown, after: unknown, path: Path = []): Path | null {
  if (isBinding(before)) return same(before, after) ? null : path;
  if (Array.isArray(before)) {
    const carriers = before.map((item, i) => ({ item, i })).filter(({ item }) => bindingsIn(item).length > 0);
    if (carriers.length === 0) return null;
    const items: unknown[] = Array.isArray(after) ? after : [];
    const used = new Set<number>();
    for (const { item, i } of carriers) {
      const name = identity(item);
      const named = name === null ? [] : items.map((v, j) => (identity(v) === name ? j : -1)).filter((j) => j >= 0);
      const candidates = named.length > 0 ? named : [i, ...items.map((_, j) => j).filter((j) => j !== i)];
      const j = candidates.find((c) => c < items.length && !used.has(c) && lostBinding(item, items[c]) === null);
      if (j === undefined) return [...path, i, ...bindingsIn(item)[0]!.path];
      used.add(j);
    }
    return null;
  }
  if (isObject(before)) {
    for (const k of Object.keys(before)) {
      const lost = lostBinding(before[k], isObject(after) && hasOwn(after, k) ? after[k] : undefined, [...path, k]);
      if (lost) return lost;
    }
  }
  return null;
}

/** The first link inside `value` the renderer would refuse. `key` is the prop the value sits under. */
export function unsafeLink(value: unknown, key: string, path: Path = []): Path | null {
  if (typeof value === "string") return URL_KEYS.has(key) && value.trim() !== "" && safeUrl(value, key) === null ? path : null;
  if (isBinding(value)) return null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const bad = unsafeLink(value[i], key, [...path, i]);
      if (bad) return bad;
    }
    return null;
  }
  if (isObject(value)) {
    for (const k of Object.keys(value)) {
      const bad = unsafeLink(value[k], k, [...path, k]);
      if (bad) return bad;
    }
  }
  return null;
}
