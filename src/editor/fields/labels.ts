import { pathText } from "./values";
import type { Problem } from "./schema";

/**
 * Every word the generated fields print, in English. `{name}` parts are filled
 * in; a translation keeps the ones it needs.
 */
export const INSPECTOR_FIELD_LABELS = {
  group: "Content",
  more: "More fields",
  moreSet: "More fields ({count} set)",
  notSet: "Not set",
  notSetDefault: "Not set (default: {value})",
  yes: "Yes",
  no: "No",
  current: "{value} (current)",
  item: "Item {number}",
  itemCount: "{count}",
  addItem: "Add item to {field}",
  moveUp: "Move {item} up",
  moveDown: "Move {item} down",
  remove: "Remove {item}",
  open: "Edit {item}",
  showAll: "Show all {count} items",
  moved: "{item} is now {position} of {count}.",
  removed: "{item} removed.",
  removeBound: "{item} reads from data: {path}. Removing it removes that connection.",
  removeConfirm: "Remove anyway",
  removedBound: "{item} removed, with its connection to data: {path}.",
  undoHint: "Undo brings it back.",
  fromData: "From data: {path}",
  replace: "Replace with a fixed value",
  replaceTitle: "New fixed value for {field}",
  replaceConfirm: "Use this value",
  replaceEmpty: "Enter a value first.",
  cancel: "Cancel",
  fixed: "Fixed value (was from data)",
  bind: "Read from data",
  bindPath: "Data path for {field}",
  bindConfirm: "Connect",
  bindHelp: "for example item.name",
  json: "JSON",
  apply: "Apply",
  discard: "Discard my text",
  jsonBindings: "Values from data in this JSON",
  jsonFinishFirst: "Apply or discard your text first.",
  notApplied: "Not applied: {problem}",
  unapplied: "Not applied yet.",
  storedProblem: "The page's current value breaks a rule: {problem} It stays as it is until you change it.",
  changedMeanwhile: "This value changed while you were editing. Your text is kept.",
  keepMine: "Keep my text",
  useCurrent: "Use the page's value",
  waiting: "Kept, but not applied: {fields}",
  waitingTitle: "Unfinished edits elsewhere",
  problemType: "it must be {limit}.",
  problemEnum: "it must be one of: {limit}.",
  problemMinimum: "it must be {limit} or more.",
  problemMaximum: "it must be {limit} or less.",
  problemMoreThan: "it must be more than {limit}.",
  problemLessThan: "it must be less than {limit}.",
  problemMultipleOf: "it must be a multiple of {limit}.",
  problemPattern: "it does not have the right form ({limit}).",
  problemMinLength: "it needs at least {limit} characters.",
  problemMaxLength: "it takes at most {limit} characters.",
  problemMinItems: "it needs at least {limit} items.",
  problemMaxItems: "it takes at most {limit} items.",
  problemRequired: "{limit} is missing.",
  problemUnknown: "{limit} is not a known property.",
  problemNoBinding: "this place does not take a value from data.",
  problemLink: "this link is not allowed. Use a page address, #anchor, https, mailto or tel.",
  problemOption: "the chart option has something that is not allowed here.",
  problemLostBinding: "this value comes from data. Use \"Replace with a fixed value\" to change it.",
  problemJson: "it is not valid JSON.",
  problemEmpty: "it can't be left empty. Enter a value, or undo.",
  at: "{path}: {problem}",
};

export type InspectorFieldLabels = typeof INSPECTOR_FIELD_LABELS;
export type LabelKey = keyof InspectorFieldLabels;

/** What a host can say about one field in its own language. */
export interface InspectorFieldText {
  label?: string;
  hint?: string;
  /** Words for the choices of a select, by value. */
  options?: Record<string, string>;
}

export interface InspectorFieldsOptions {
  /**
   * Which elements get fields built from their description: `true` (default)
   * for all, `false` for none, or a list of element types.
   *
   * This is what the panel shows, not a permission. A host that must forbid an
   * edit checks it where the change is saved.
   */
  generated?: boolean | readonly string[];
  /** Show the JSON field for values that have no simple field. Default `true`. */
  json?: boolean;
  /** Replacement words; anything left out stays English. */
  labels?: Partial<InspectorFieldLabels>;
  /**
   * Names, hints and choices of one field. `path` has no list positions:
   * `columns.label` for the label of any column.
   */
  describeField?: (field: { type: string; path: string; name: string }) => InspectorFieldText | undefined;
}

export type Say = (key: LabelKey, values?: Record<string, string | number>) => string;

export function speaker(labels: Partial<InspectorFieldLabels> | undefined): Say {
  return (key, values) => (labels?.[key] ?? INSPECTOR_FIELD_LABELS[key]).replace(/\{(\w+)\}/g, (all, k: string) => (values && k in values ? String(values[k]) : all));
}

export function problemText(say: Say, p: Problem): string {
  const key = `problem${p.code[0]!.toUpperCase()}${p.code.slice(1)}` as LabelKey;
  const problem = say(key, { limit: p.limit ?? "" });
  return p.path.length ? say("at", { path: pathText(p.path), problem }) : problem;
}

/** `emptyText` -> `Empty text` */
export function humanize(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function fieldsEnabled(options: InspectorFieldsOptions | undefined, type: string): boolean {
  const g = options?.generated ?? true;
  return typeof g === "boolean" ? g : g.includes(type);
}
