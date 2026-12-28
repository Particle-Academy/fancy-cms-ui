/**
 * Descriptions for the native elements the island catalogue does not cover.
 *
 * The inspector builds its fields from a JSON Schema per element type. Islands
 * bring theirs (`islands/catalogue.json`, plus whatever the host registers);
 * these five native types get the same kind of description here.
 *
 * `tests/inspector-descriptions.test.tsx` checks each one against the renderer:
 * every prop listed here changes what is drawn, and no prop the renderer reads
 * is missing.
 */
import { BUILTIN_ISLAND_CATALOGUE, type JsonSchema } from "../../islands/catalogue";
import type { Json } from "../../document/types";
import { hasOwn, own } from "../../document/own";

/** What the inspector needs to know about one element type. */
export interface ElementDescription {
  description: string;
  /** JSON Schema for `node.props`; always `type: "object"`. */
  props: JsonSchema;
  example?: { [key: string]: Json };
}

const TEXT: JsonSchema = { $ref: "#/$defs/Text" };
const bound = (schema: JsonSchema, description?: string): JsonSchema => ({
  anyOf: [schema, { $ref: "#/$defs/Binding" }],
  ...(description ? { description } : {}),
});
// Empty is allowed: no operation removes a property, so "" is how an anchor is taken away.
const ANCHOR = bound({ type: "string", pattern: "^([a-z][a-z0-9-]{0,63})?$" }, "a name for links on this page, such as pricing for #pricing; lowercase letters, digits and hyphens");
const HREF: JsonSchema = { title: "Link", $ref: "#/$defs/Text", description: "a page address, #anchor, https, mailto or tel link" };

export const NATIVE_DESCRIPTIONS: { readonly [type: string]: ElementDescription } = {
  heading: {
    description: "A heading.",
    props: {
      type: "object",
      required: ["content"],
      properties: {
        content: TEXT,
        level: bound({ enum: [1, 2, 3, 4, 5, 6], default: 2 }, "1 is the page title; use one per page"),
        anchor: ANCHOR,
      },
    },
    example: { content: "Plans and prices", level: 2 },
  },
  link: {
    description: "A text link.",
    props: { type: "object", required: ["content", "href"], properties: { content: TEXT, href: HREF, anchor: ANCHOR } },
    example: { content: "Read the guide", href: "/guide" },
  },
  button: {
    description: "A button that links somewhere.",
    props: {
      type: "object",
      required: ["label", "href"],
      properties: {
        label: TEXT,
        href: HREF,
        variant: bound({ enum: ["primary", "outline", "ghost"], default: "primary" }),
        content: { $ref: "#/$defs/Text", description: "used only when the label is empty" },
        anchor: ANCHOR,
      },
    },
    example: { label: "Start now", href: "/start", variant: "primary" },
  },
  list: {
    description: "A bulleted or numbered list.",
    props: {
      type: "object",
      required: ["items"],
      properties: {
        items: bound({ type: "array", items: { type: ["string", "number"] } }),
        ordered: bound({ type: "boolean", default: false }, "numbers instead of bullets"),
        anchor: ANCHOR,
      },
    },
    example: { items: ["First point", "Second point"], ordered: false },
  },
  callout: {
    description: "A highlighted note.",
    props: {
      type: "object",
      required: ["content"],
      properties: {
        content: TEXT,
        variant: bound({ enum: ["info", "success", "warning", "danger"], default: "info" }),
        anchor: ANCHOR,
      },
    },
    example: { content: "Orders close on Friday.", variant: "info" },
  },
};

/** The shared `#/$defs/*` every description may refer to. */
export const FIELD_DEFS = BUILTIN_ISLAND_CATALOGUE.$defs;

/** The description of an element type: the native five, the built-in islands, then the host's. */
export function descriptionOf(type: string, islands?: { [type: string]: ElementDescription }): ElementDescription | undefined {
  return own(NATIVE_DESCRIPTIONS, type) ?? own(islands, type) ?? (hasOwn(BUILTIN_ISLAND_CATALOGUE.types, type) ? BUILTIN_ISLAND_CATALOGUE.types[type] : undefined);
}
