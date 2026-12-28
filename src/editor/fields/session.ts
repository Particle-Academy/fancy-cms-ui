import type { Node, PageDoc } from "../../document/types";
import { own } from "../../document/own";
import { canonical, matchItems, same, type Value } from "./values";

/**
 * Where a field sits: node id, prop, then property names and list item keys.
 * Item keys (`#3`) follow an item when the list changes around it; positions
 * would not.
 */
export type FieldKey = readonly string[];
const id = (key: FieldKey): string => JSON.stringify(key);

/** Text a person typed that has not become a value: unfinished or refused. */
export interface HeldText {
  key: FieldKey;
  label: string;
  text: string;
  /** The value it was started from. */
  base: string;
}

/** A fixed value being prepared to take the place of one binding, `from`. */
export interface Replacement {
  value: Value;
  from: string;
}

/**
 * What the inspector remembers while it is open and the document does not
 * hold: unfinished text, which list item is which, open items, and which
 * values a person took off their data. It outlives selection changes; nothing
 * in it is ever saved to the page.
 */
export class FieldSession {
  private texts = new Map<string, HeldText>();
  private lists = new Map<string, { items: readonly unknown[]; keys: readonly string[] }>();
  private replacing = new Map<string, Replacement>();
  private replaced = new Set<string>();
  private opened = new Set<string>();
  private listeners = new Set<() => void>();
  private version = 0;
  private next = 0;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  snapshot = (): number => this.version;
  private notify(): void {
    this.version++;
    for (const l of this.listeners) l();
  }

  // ── unfinished text ──
  text(key: FieldKey): HeldText | undefined {
    return this.texts.get(id(key));
  }
  hold(key: FieldKey, label: string, text: string, base: Value): void {
    const k = id(key);
    this.texts.set(k, { key, label, text, base: this.texts.get(k)?.base ?? canonical(base) });
    this.notify();
  }
  /** The person chose their text over a value that changed: it now starts from that value. */
  rebase(key: FieldKey, base: Value): void {
    const held = this.texts.get(id(key));
    if (held) this.texts.set(id(key), { ...held, base: canonical(base) });
    this.notify();
  }
  drop(key: FieldKey): void {
    if (this.texts.delete(id(key))) this.notify();
  }
  holdsUnder(key: FieldKey): boolean {
    return [...this.texts.values()].some((h) => key.every((part, i) => h.key[i] === part));
  }
  /** Held text no field on screen shows: another node's, or a list item's that is gone. */
  elsewhere(nodeId: string | null): HeldText[] {
    return [...this.texts.values()].filter((h) => h.key[0] !== nodeId || !this.live(h.key));
  }
  private live(key: FieldKey): boolean {
    return key.every((part, i) => !part.startsWith("#") || (this.lists.get(id(key.slice(0, i)))?.keys.includes(part) ?? false));
  }

  // ── which item is which ──
  /** A key per item of the list at `key`. An item keeps its key while it can be recognised. */
  keys(key: FieldKey, items: readonly unknown[]): readonly string[] {
    const k = id(key);
    const seen = this.lists.get(k);
    if (seen && (seen.items === items || same(seen.items, items))) return seen.keys;
    const from = seen ? matchItems(seen.items, items) : [];
    const keys = items.map((_, j) => (from[j] === undefined || from[j]! < 0 ? this.newKey() : seen!.keys[from[j]!]!));
    this.lists.set(k, { items, keys });
    return keys;
  }
  /** Our own change to a list: the keys are known, not guessed. */
  setKeys(key: FieldKey, items: readonly unknown[], keys: readonly string[]): void {
    this.lists.set(id(key), { items, keys });
  }
  newKey(): string {
    return `#${this.next++}`;
  }

  // ── open items, replaced bindings ──
  isOpen(key: FieldKey): boolean {
    return this.opened.has(id(key));
  }
  setOpen(key: FieldKey, open: boolean): void {
    if (open) this.opened.add(id(key));
    else this.opened.delete(id(key));
    this.notify();
  }
  replacement(key: FieldKey): Replacement | undefined {
    return this.replacing.get(id(key));
  }
  setReplacement(key: FieldKey, value: Replacement | null): void {
    if (value) this.replacing.set(id(key), value);
    else {
      this.replacing.delete(id(key));
      for (const [k, h] of this.texts) if (key.every((part, i) => h.key[i] === part)) this.texts.delete(k);
    }
    this.notify();
  }
  markReplaced(key: FieldKey): void {
    this.replaced.add(id(key));
  }
  /** Places below `key` (named by their last part) that were taken off data. */
  replacedUnder(key: FieldKey): string[] {
    return [...this.replaced].map((k) => JSON.parse(k) as string[]).filter((k) => k.length === key.length + 1 && key.every((part, i) => k[i] === part)).map((k) => k[k.length - 1]!);
  }
  wasReplaced(key: FieldKey): boolean {
    return this.replaced.has(id(key));
  }
}

/** The prop a generated field edits, read out of a document. `undefined` when the node is gone. */
export function readProp(doc: PageDoc, nodeId: string, prop: string): { value: Value } | undefined {
  const node = own(doc.nodes, nodeId) as Node | undefined;
  return node ? { value: own(node.props as Record<string, Value>, prop) } : undefined;
}
