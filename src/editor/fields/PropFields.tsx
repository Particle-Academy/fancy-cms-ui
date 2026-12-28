/**
 * The inspector's fields for an element's own props, built from its
 * description (see `descriptions.ts`). Both inspectors render this.
 *
 * Plain controls on the `--fcms-*` tokens, like the rest of the editor chrome:
 * `Editor` is on the main entry, which must load without the optional
 * react-fancy peer (see the note in Editor.tsx).
 *
 * Every edit leaves here as a new value for ONE prop. The caller turns it into
 * a `set_node_props`.
 */
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactElement, type ReactNode } from "react";
import { isBinding, type Binding, type Json, type Node } from "../../document/types";
import { hasOwn } from "../../document/own";
import { validateEchartOption } from "../../islands/echart-option";
import { FIELD_DEFS, type ElementDescription } from "./descriptions";
import { fieldModel, initial, objectFields, problemIn, type FieldDef, type FieldModel, type Problem } from "./schema";
import { humanize, problemText, speaker, type InspectorFieldsOptions, type InspectorFieldText, type Say } from "./labels";
import { bindingsIn, canonical, isObject, lostBinding, pathText, same, setAt, unsafeLink, type JsonObject, type Path, type Value } from "./values";
import type { FieldKey, FieldSession } from "./session";

interface InputEvents {
  onFocus?: () => void;
  onBlur?: () => void;
  onCompositionStart?: () => void;
  onCompositionEnd?: () => void;
}

export interface PropFieldsProps {
  node: Node;
  description: ElementDescription;
  options?: InspectorFieldsOptions;
  session: FieldSession;
  /** The prop's value as the person should see it: their own pending edit, else the page's. */
  read: (prop: string) => Value;
  /** One prop's new value. `now` for a finished step (a move, an applied JSON), not a keystroke. */
  commit: (prop: string, value: Json, now: boolean) => void;
  events?: (prop: string) => InputEvents;
  /** The editor keeps its own undo history. */
  canUndo?: boolean;
  /** Offer to connect a value to a data path (EditablePage always has). */
  allowBind?: boolean;
}

/** Handles the inspector's style fields already use; a prop of the same name is `props.<name>`. */
const TAKEN = new Set(["background", "color", "fontSize", "padding", "opacity"]);
const LONG_TEXT = new Set(["content", "text", "body", "summary", "description", "quote", "message"]);
const FIRST_ITEMS = 50;

interface Shared {
  type: string;
  prop: string;
  say: Say;
  uid: string;
  session: FieldSession;
  events: InputEvents;
  json: boolean;
  canUndo: boolean;
  allowBind: boolean;
  /** Bindings the prop holds now: they pass the description's rules wherever they are. */
  known: ReadonlySet<string>;
  describe: (path: string, name: string) => InspectorFieldText;
}

type Change = (next: Value, now?: boolean) => void;

interface FieldProps {
  s: Shared;
  name: string;
  /** Overrides the field's own label. */
  title?: string;
  /** Where it is on the page now: `columns[0].label`. */
  at: Path;
  /** The same without positions, for the host's wording: `columns.label`. */
  path: string;
  k: FieldKey;
  model: FieldModel;
  /** The prop name a link check goes by (list items take the list's). */
  linkKey: string;
  value: Value;
  onChange: Change;
  /** The property can be taken away again. Top-level props cannot: no operation removes one. */
  clearable: boolean;
  sample?: Json;
}

export function PropFields({ node, description, options, session, read, commit, events, canUndo = false, allowBind = false }: PropFieldsProps): ReactElement | null {
  useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const uid = useId();
  const say = useMemo(() => speaker(options?.labels), [options?.labels]);
  const fields = useMemo(() => objectFields(description.props, FIELD_DEFS), [description.props]);
  const json = options?.json !== false;
  const shown = fields.filter((f) => json || f.model.kind !== "json" || isBinding(read(f.name)));
  if (shown.length === 0) return null;

  const type = node.type;
  const example = description.example ?? {};
  const render = (f: FieldDef) => {
    const value = read(f.name);
    const s: Shared = {
      type, prop: f.name, say, uid, session, json, canUndo, allowBind,
      events: events?.(f.name) ?? {},
      known: new Set(bindingsIn(value).map((b) => canonical(b.binding))),
      describe: (path, name) => options?.describeField?.({ type, path, name }) ?? {},
    };
    return (
      <Field
        key={`${node.id}/${f.name}`} s={s} name={f.name} at={[f.name]} path={f.name} k={[node.id, f.name]} model={f.model} linkKey={f.name}
        value={value} clearable={false} sample={example[f.name]}
        onChange={(next, now) => {
          if (next !== undefined && !same(next, value)) commit(f.name, next, now ?? false);
        }}
      />
    );
  };
  return (
    <div
      role="group" aria-label={say("group")} data-cms-fields={type} style={{ display: "flex", flexDirection: "column", gap: 10, paddingBottom: 12, marginBottom: 12, borderBottom: `1px solid ${BORDER}` }}
      // The page behind an inline panel listens for arrows and Delete. Escape still closes it.
      onKeyDown={(e) => {
        if (e.key !== "Escape") e.stopPropagation();
      }}
    >
      <Folded s={{ say, session, uid }} k={[node.id]} fields={shown} value={Object.fromEntries(shown.map((f) => [f.name, read(f.name)]))} sample={example} render={render} />
    </div>
  );
}

/** Text the person left unfinished on something that is no longer in front of them. */
export function HeldElsewhere({ session, nodeId, options }: { session: FieldSession; nodeId: string | null; options?: InspectorFieldsOptions }): ReactElement | null {
  useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  const say = speaker(options?.labels);
  const held = session.elsewhere(nodeId);
  if (held.length === 0) return null;
  return (
    <div role="status" data-cms-held="" style={{ ...notice, marginBottom: 12 }}>
      <strong>{say("waitingTitle")}</strong>
      {held.map((h) => (
        <div key={JSON.stringify(h.key)} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>{say("waiting", { fields: `${h.key[0]} / ${h.label}` })}</span>
          <pre style={{ margin: 0, maxHeight: 80, overflow: "auto", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{h.text}</pre>
          <span><button type="button" style={button} onClick={() => session.drop(h.key)}>{say("discard")}</button></span>
        </div>
      ))}
    </div>
  );
}

/** Fields the description requires or its example uses, then the rest behind "More fields". */
function Folded({ s, k, fields, value, sample, render }: { s: Pick<Shared, "say" | "session" | "uid">; k: FieldKey; fields: readonly FieldDef[]; value: JsonObject | { [key: string]: Value }; sample?: Json; render: (f: FieldDef) => ReactNode }): ReactElement {
  const used = isObject(sample) ? sample : {};
  const main = fields.filter((f) => f.required || hasOwn(used, f.name));
  const first = main.length > 0 ? main : fields.slice(0, 4);
  const rest = fields.filter((f) => !first.includes(f));
  const key = [...k, "more"];
  const open = s.session.isOpen(key);
  const set = rest.filter((f) => value[f.name] !== undefined).length;
  const body = `${s.uid}-${encodeURIComponent(key.join("/"))}`;
  return (
    <>
      {first.map(render)}
      {rest.length > 0 ? (
        <>
          <button type="button" data-cms-more="" aria-expanded={open} aria-controls={body} style={{ ...button, alignSelf: "flex-start" }} onClick={() => s.session.setOpen(key, !open)}>
            <span aria-hidden="true">{open ? "▾ " : "▸ "}</span>
            {set > 0 ? s.say("moreSet", { count: set }) : s.say("more")}
          </button>
          <div id={body} hidden={!open} style={open ? column : undefined}>{rest.map(render)}</div>
        </>
      ) : null}
    </>
  );
}

function Field(props: FieldProps): ReactElement | null {
  const { s, model, value, k } = props;
  const check = (v: Value) => checkValue(props, v);
  if (isBinding(value)) return <BoundField {...props} binding={value} check={check} />;
  // A stored value of another shape than described can only be shown as it is.
  const kind = (model.kind === "list" && value !== undefined && !Array.isArray(value)) || (model.kind === "object" && value !== undefined && !isObject(value)) ? "json" : model.kind;
  if (kind === "json") return s.json ? <JsonField {...props} check={check} /> : null;
  if (model.kind === "list") return <ListField {...props} model={model} check={check} />;
  if (model.kind === "object") {
    return (
      <fieldset data-cms-field={handleOf(props.at)} style={fieldset}>
        <legend style={{ ...caption, padding: 0 }}>{labelOf(props)}</legend>
        <Mark s={s} k={k} />
        <Hint id={undefined} text={hintOf(props)} />
        <ObjectBody {...props} fields={model.fields} />
      </fieldset>
    );
  }
  return <SimpleField {...props} check={check} />;
}

/** The first rule a value breaks: the description's, then the renderer's own checks. */
function checkValue({ s, model, linkKey, at }: Pick<FieldProps, "s" | "model" | "linkKey" | "at">, v: Value): Problem | null {
  const broken = problemIn(v, model.schema, FIELD_DEFS, s.known);
  if (broken) return broken;
  const link = unsafeLink(v, linkKey);
  if (link) return { code: "link", path: link };
  if (s.type === "echart" && at.length === 1 && at[0] === "option") {
    const refused = validateEchartOption(v)[0];
    if (refused !== undefined) return { code: "option", path: refused === "$" ? [] : [refused.replace(/^\$\./, "")] };
  }
  return null;
}

const labelOf = (p: FieldProps): string => p.title ?? p.s.describe(p.path, p.name).label ?? p.model.title ?? humanize(p.name);
const hintOf = (p: FieldProps): string | undefined => p.s.describe(p.path, p.name).hint ?? p.model.hint;
const handleOf = (at: Path): string => (at.length === 1 && TAKEN.has(String(at[0])) ? `props.${at[0]}` : pathText(at));

function ObjectBody({ s, at, path, k, value, onChange, fields, sample, model }: FieldProps & { fields: readonly FieldDef[] }): ReactElement {
  const object = isObject(value) ? value : undefined;
  return (
    <Folded
      s={s} k={k} fields={fields.filter((f) => s.json || f.model.kind !== "json")} value={object ?? {}} sample={fields.length > 4 ? sample : Object.fromEntries(fields.map((f) => [f.name, true]))}
      render={(f) => (
        <Field
          key={f.name} s={s} name={f.name} at={[...at, f.name]} path={`${path}.${f.name}`} k={[...k, f.name]} model={f.model} linkKey={f.name}
          value={object && hasOwn(object, f.name) ? object[f.name] : undefined} clearable={!f.required} sample={isObject(sample) ? sample[f.name] : undefined}
          onChange={(next, now) => {
            // A group that was absent starts with its required parts, so what is saved is complete.
            const start = object ?? (initial(model.schema, FIELD_DEFS) as JsonObject);
            const { [f.name]: _old, ...others } = start;
            onChange(next === undefined ? others : { ...start, [f.name]: next }, now);
          }}
        />
      )}
    />
  );
}

// ── one value ────────────────────────────────────────────────────────────────

function SimpleField(props: FieldProps & { check: (v: Value) => Problem | null }): ReactElement {
  const { s, k, model, value, onChange, clearable, check, at } = props;
  const { say, session, events } = s;
  const label = labelOf(props);
  const handle = handleOf(at);
  const id = `${s.uid}-${handle}`;
  const held = session.text(k);
  const long = useRef(LONG_TEXT.has(props.name));
  if (typeof value === "string" && value.includes("\n")) long.current = true; // a one-line input would drop the line breaks

  const parse = (text: string): { value: Value } | { problem: Problem } => {
    if (text === "") {
      if (model.nullable) return { value: null };
      if (clearable) return { value: undefined };
      if (model.kind === "number" || (model.kind === "text" && !model.accepts.includes("string"))) return { problem: { code: "empty", path: [] } };
    }
    const n = text.trim() === "" ? NaN : Number(text);
    const candidates: Value[] = model.kind === "number" ? [n] : typeof value === "number" && !Number.isNaN(n) ? [n, text] : Number.isNaN(n) ? [text] : [text, n];
    let problem: Problem | null = null;
    for (const c of candidates) {
      if (typeof c === "number" && !Number.isFinite(c)) {
        problem ??= { code: "type", path: [], limit: "number" };
        continue;
      }
      const p = check(c);
      if (!p) return { value: c };
      problem ??= p;
    }
    return { problem: problem! };
  };
  const type = (text: string) => {
    const r = parse(text);
    if ("problem" in r) return session.hold(k, label, text, value);
    session.drop(k);
    onChange(r.value);
  };

  const parsed = held ? parse(held.text) : null;
  const refused = parsed && "problem" in parsed ? parsed.problem : null;
  const stored = !held && value !== undefined ? check(value) : null;
  const hint = hintOf(props);
  const describedBy = [hint ? `${id}-hint` : "", held || stored ? `${id}-note` : ""].filter(Boolean).join(" ") || undefined;
  const common = { id, "data-cms-field": handle, "aria-describedby": describedBy, "aria-invalid": refused || stored ? true : undefined, ...events };

  let control: ReactElement;
  if (model.kind === "switch") {
    const on = value === undefined ? model.default === true : value === true || value === "true";
    control = <input {...common} type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked, true)} style={{ width: 18, height: 18, margin: 0, accentColor: ACCENT, flex: "none" }} />;
  } else if (model.kind === "select") {
    const words = s.describe(props.path, props.name).options ?? {};
    const word = (v: Json) => words[String(v)] ?? (v === true ? say("yes") : v === false ? say("no") : typeof v === "string" ? humanize(v) : String(v));
    const index = value === undefined || value === null ? -1 : model.options.findIndex((o) => same(o, value));
    const empty = value === undefined || value === null || clearable || model.nullable;
    const unlisted = index < 0 && value !== undefined && value !== null;
    control = (
      <select
        {...common} style={input} value={unlisted ? "current" : index < 0 ? "" : String(index)}
        onChange={(e) => {
          if (e.target.value === "current") return;
          onChange(e.target.value === "" ? (model.nullable ? null : clearable ? undefined : value) : model.options[Number(e.target.value)], true);
        }}
      >
        {empty ? <option value="">{model.default === undefined || model.default === null ? say("notSet") : say("notSetDefault", { value: word(model.default) })}</option> : null}
        {unlisted ? <option value="current">{say("current", { value: typeof value === "string" ? value : JSON.stringify(value) })}</option> : null}
        {model.options.map((o, i) => <option key={i} value={String(i)}>{word(o)}</option>)}
      </select>
    );
  } else {
    const plain = value === undefined || value === null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
    const text = held?.text ?? plain;
    const placeholder = value === undefined && model.default !== undefined && model.default !== null ? String(model.default) : undefined;
    if (model.kind === "number") {
      control = <input {...common} style={input} type="number" min={model.min} max={model.max} step={model.integer ? 1 : "any"} placeholder={placeholder} value={held ? text : typeof value === "number" ? value : text} onChange={(e) => type(e.target.value)} />;
    } else if (long.current) {
      control = <textarea {...common} style={{ ...input, minHeight: 56, resize: "vertical" }} placeholder={placeholder} value={text} onChange={(e) => type(e.target.value)} />;
    } else {
      control = <input {...common} style={input} type="text" placeholder={placeholder} value={text} onChange={(e) => type(e.target.value)} />;
    }
  }

  const row = model.kind === "switch";
  return (
    <div style={{ ...column, gap: 4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {row ? control : null}
        <label htmlFor={id} style={{ ...caption, flex: 1, ...(row ? { fontSize: 13, opacity: 1 } : {}) }}>{label}</label>
        <BindAction {...props} label={label} />
      </div>
      {row ? null : control}
      <Mark s={s} k={k} />
      <Hint id={`${id}-hint`} text={hint} />
      {held ? (
        <div id={`${id}-note`} role="status" data-cms-refused={handle} style={problemStyle}>
          {held.base !== canonical(value) ? <div>{say("changedMeanwhile")}</div> : null}
          <div>{refused ? say("notApplied", { problem: problemText(say, refused) }) : say("unapplied")}</div>
          <button type="button" style={button} onClick={() => session.drop(k)}>{say("discard")}</button>
        </div>
      ) : stored ? (
        <div id={`${id}-note`} data-cms-stored-problem={handle} style={problemStyle}>{say("storedProblem", { problem: problemText(say, stored) })}</div>
      ) : null}
    </div>
  );
}

// ── a value from data ────────────────────────────────────────────────────────

/** Shows where a value comes from. Only the separate replace action changes it. */
function BoundField(props: FieldProps & { binding: Binding; check: (v: Value) => Problem | null; blocked?: string }): ReactElement {
  const { s, k, at, binding, model, check, onChange, blocked } = props;
  const { say, session } = s;
  const label = labelOf(props);
  const id = `${s.uid}-${handleOf(at)}-bound`;
  const slot = [...k, "new"];
  const from = canonical(binding);
  const started = session.replacement(slot);
  // Started on another binding than the one here now (someone changed it): never apply it to this one.
  const draft = started?.from === from ? started : undefined;
  const [problem, setProblem] = useState<string | null>(null);
  const held = session.text(k);

  const replace = (v: Value) => {
    if (v === undefined) return setProblem(say("replaceEmpty"));
    const p: Problem | null = isBinding(v) ? { code: "noBinding", path: [] } : check(v);
    if (p) return setProblem(say("notApplied", { problem: problemText(say, p) }));
    setProblem(null);
    session.setReplacement(slot, null);
    session.markReplaced(k);
    onChange(v, true);
  };
  const cancel = () => {
    setProblem(null);
    session.setReplacement(slot, null);
  };
  const inner: FieldProps = {
    ...props, title: say("replaceTitle", { field: label }), at: [...at, "new"], k: slot, value: draft?.value, clearable: true,
    onChange: (next) => {
      setProblem(null);
      session.setReplacement(slot, { value: next, from });
    },
  };
  // A shape with no simple field is replaced through JSON; without the JSON field there is no way to.
  const byJson = model.kind === "json";
  return (
    <div role="group" aria-labelledby={id} data-cms-field={handleOf(at)} data-cms-bound={binding.$bind} style={{ ...column, gap: 4 }}>
      <span id={id} style={caption}>{label}</span>
      <div style={{ ...notice, borderColor: ACCENT }}>
        <span style={{ overflowWrap: "anywhere" }}>{say("fromData", { path: binding.$bind })}</span>
        {!started && (!byJson || s.json) ? (
          <button
            type="button" data-cms-replace={handleOf(at)} aria-label={`${say("replace")}: ${label}`} style={{ ...button, alignSelf: "flex-start" }} aria-disabled={blocked ? true : undefined}
            onClick={() => {
              if (blocked) return setProblem(blocked);
              session.setReplacement(slot, { from, value: model.kind === "switch" ? false : model.kind === "list" ? [] : model.kind === "object" ? initial(model.schema, FIELD_DEFS) : undefined });
            }}
          >
            {say("replace")}
          </button>
        ) : null}
        {draft ? (
          <div data-cms-replacing="" style={column}>
            {byJson ? <JsonField {...inner} value={undefined} check={check} applyLabel={say("replaceConfirm")} onChange={replace} /> : <Field {...inner} s={{ ...s, allowBind: false }} />}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {byJson ? null : (
                <button
                  type="button" data-cms-replace-confirm="" style={button}
                  onClick={() => {
                    if (!session.holdsUnder(slot)) replace(draft.value);
                  }}
                >
                  {say("replaceConfirm")}
                </button>
              )}
              <button type="button" style={button} onClick={cancel}>{say("cancel")}</button>
            </div>
          </div>
        ) : null}
        {started && !draft ? (
          <div role="status" style={problemStyle}>
            <div>{say("changedMeanwhile")}</div>
            {session.text(slot) ? <pre style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{session.text(slot)!.text}</pre> : null}
            <button type="button" style={button} onClick={cancel}>{say("discard")}</button>
          </div>
        ) : null}
        {problem ? <div role="alert" style={problemStyle}>{problem}</div> : null}
      </div>
      {held ? (
        <div role="status" style={problemStyle}>
          <div>{say("changedMeanwhile")}</div>
          <pre style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{held.text}</pre>
          <button type="button" style={button} onClick={() => session.drop(k)}>{say("discard")}</button>
        </div>
      ) : null}
    </div>
  );
}

/** Connect a fixed value to a data path. Only where the surface offers it. */
function BindAction({ s, at, model, onChange, label }: FieldProps & { label: string }): ReactElement | null {
  const [path, setPath] = useState<string | null>(null);
  if (!s.allowBind || at.length !== 1 || !model.bindable) return null;
  const { say } = s;
  if (path === null) return <button type="button" data-cms-bind={String(at[0])} title={say("bind")} aria-label={`${say("bind")}: ${label}`} style={iconButton} onClick={() => setPath("")}>🔗</button>;
  const connect = () => {
    if (path.trim() === "") return;
    setPath(null);
    onChange({ $bind: path.trim() } as unknown as Json, true);
  };
  return (
    <span style={{ display: "flex", gap: 4, flex: 2, flexWrap: "wrap" }}>
      <input
        autoFocus style={{ ...input, flex: 1, minWidth: 90 }} aria-label={say("bindPath", { field: label })} placeholder={say("bindHelp")} value={path} onChange={(e) => setPath(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") connect();
        }}
      />
      <button type="button" style={button} onClick={connect}>{say("bindConfirm")}</button>
      <button type="button" style={button} onClick={() => setPath(null)}>{say("cancel")}</button>
    </span>
  );
}

// ── JSON ─────────────────────────────────────────────────────────────────────

function JsonField(props: FieldProps & { check: (v: Value) => Problem | null; applyLabel?: string }): ReactElement {
  const { s, k, at, value, onChange, check, applyLabel, path } = props;
  const { say, session, events } = s;
  const label = labelOf(props);
  const handle = handleOf(at);
  const id = `${s.uid}-${handle}`;
  const held = session.text(k);
  const pretty = value === undefined ? "" : JSON.stringify(value, null, 2);
  const text = held?.text ?? pretty;
  const moved = held !== undefined && held.base !== canonical(value);

  const read = (raw: string): { value: Json } | { problem: Problem } => {
    let next: Json;
    try {
      next = JSON.parse(raw) as Json;
    } catch {
      return { problem: { code: "json", path: [] } };
    }
    const lost = lostBinding(value, next);
    if (lost) return { problem: { code: "lostBinding", path: lost } };
    const p = check(next);
    return p ? { problem: p } : { value: next };
  };
  const result = held ? read(held.text) : null;
  const refused = result && "problem" in result ? result.problem : null;
  const apply = () => {
    if (!result || "problem" in result || moved) return;
    session.drop(k);
    onChange(result.value, true);
  };
  const stored = !held && value !== undefined ? check(value) : null;
  const hint = hintOf(props);
  const inside = value === undefined ? [] : bindingsIn(value);
  const fixed = session.replacedUnder(k).filter((p) => p.startsWith("@") && !inside.some((b) => `@${pathText(b.path)}` === p));
  return (
    <div style={{ ...column, gap: 4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <label htmlFor={id} style={{ ...caption, flex: 1 }}>{label} <span style={{ opacity: 0.8 }}>({say("json")})</span></label>
        <BindAction {...props} label={label} />
      </div>
      <textarea
        id={id} data-cms-field={handle} data-cms-json="" spellCheck={false} value={text} rows={Math.min(12, Math.max(3, text.split("\n").length))}
        aria-describedby={[hint ? `${id}-hint` : "", held || stored ? `${id}-note` : ""].filter(Boolean).join(" ") || undefined} aria-invalid={refused || stored ? true : undefined}
        style={{ ...input, fontFamily: "ui-monospace, monospace", fontSize: 12, resize: "vertical" }} {...events}
        onChange={(e) => {
          if (e.target.value === pretty) session.drop(k);
          else session.hold(k, label, e.target.value, value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) apply();
        }}
      />
      <Mark s={s} k={k} />
      <Hint id={`${id}-hint`} text={hint} />
      {held ? (
        <div id={`${id}-note`} role="status" data-cms-refused={refused ? handle : undefined} style={refused || moved ? problemStyle : notice}>
          {moved ? <div data-cms-changed-meanwhile="">{say("changedMeanwhile")}</div> : null}
          {moved ? null : <div>{refused ? say("notApplied", { problem: problemText(say, refused) }) : say("unapplied")}</div>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {moved ? (
              <button type="button" style={button} onClick={() => session.rebase(k, value)}>{say("keepMine")}</button>
            ) : (
              <button type="button" data-cms-apply={handle} style={{ ...button, opacity: refused ? 0.6 : 1 }} aria-disabled={refused ? true : undefined} onClick={apply}>{applyLabel ?? say("apply")}</button>
            )}
            <button type="button" style={button} onClick={() => session.drop(k)}>{moved ? say("useCurrent") : say("discard")}</button>
          </div>
        </div>
      ) : stored ? (
        <div id={`${id}-note`} data-cms-stored-problem={handle} style={problemStyle}>{say("storedProblem", { problem: problemText(say, stored) })}</div>
      ) : null}
      {inside.length > 0 ? (
        <div role="group" aria-label={say("jsonBindings")} style={column}>
          {inside.map((b) => {
            const where = pathText(b.path);
            return (
              <BoundField
                key={where} {...props} s={{ ...s, allowBind: false }} name={where} title={where} path={`${path}.${where}`} at={[...at, ...b.path]} k={[...k, `@${where}`]} linkKey={String([...b.path].reverse().find((p) => typeof p === "string") ?? props.linkKey)}
                model={{ kind: "json", schema: {}, bindable: false, nullable: false }} value={b.binding as unknown as Json} binding={b.binding} blocked={held ? say("jsonFinishFirst") : undefined}
                check={(v) => check(setAt(value, b.path, v as Json))} onChange={(v, now) => onChange(setAt(value, b.path, v as Json), now)}
              />
            );
          })}
        </div>
      ) : null}
      {fixed.map((p) => <span key={p} data-cms-fixed={p.slice(1)} style={badge}>{p.slice(1)}: {say("fixed")}</span>)}
    </div>
  );
}

// ── lists ────────────────────────────────────────────────────────────────────

function ListField(props: FieldProps & { model: Extract<FieldModel, { kind: "list" }>; check: (v: Value) => Problem | null }): ReactElement {
  const { s, k, at, path, name, model, value, onChange, sample } = props;
  const { say, session } = s;
  const label = labelOf(props);
  const items: readonly Json[] = Array.isArray(value) ? value : [];
  const keys = session.keys(k, items);
  const root = useRef<HTMLDivElement>(null);
  const focus = useRef<string | null>(null);
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const itemSample = Array.isArray(sample) ? Object.assign({}, ...sample.filter(isObject)) as Json : undefined;

  // Keep the keyboard where the person is: on the item they moved, added, or next to the one they removed.
  useEffect(() => {
    const target = focus.current;
    if (target === null) return;
    focus.current = null;
    root.current?.querySelector<HTMLElement>(target)?.focus();
  });

  const formOf = (v: Json): FieldModel => {
    if (isObject(v) && !isBinding(v)) return model.item.kind === "object" ? model.item : { ...model.item, kind: "json" };
    return model.item.kind === "object" ? (model.scalar ?? { ...model.item, kind: "json" }) : model.item;
  };
  const titleOf = (v: Json, i: number): string => {
    const plain = say("item", { number: i + 1 });
    if (isBinding(v)) return `${plain}: ${say("fromData", { path: v.$bind })}`;
    if (!isObject(v)) return plain;
    for (const f of ["label", "title", "name", "key", "id", "value", "text"]) {
      const t = hasOwn(v, f) ? v[f] : undefined;
      if (typeof t === "string" && t !== "") return t;
    }
    return plain;
  };
  const put = (next: Json[], nextKeys: readonly string[], now: boolean) => {
    session.setKeys(k, next, nextKeys);
    onChange(next, now);
  };
  // Only the list's own rules: an item that already breaks one stays as it is.
  const countProblem = (count: number): Problem | null => {
    return problemIn(Array.from({ length: count }, () => null), listRules(model.schema), FIELD_DEFS);
  };
  const move = (i: number, by: number, act: string) => {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    const nextKeys = [...keys];
    [next[i], next[j]] = [next[j]!, next[i]!];
    [nextKeys[i], nextKeys[j]] = [nextKeys[j]!, nextKeys[i]!];
    if (j >= FIRST_ITEMS) setAll(true);
    focus.current = `[data-cms-item-key="${keys[i]}"] > div [data-cms-act="${act}"]`;
    setNote(say("moved", { item: titleOf(items[i]!, i), position: j + 1, count: items.length }));
    put(next, nextKeys, true);
  };
  const remove = (i: number, asked: boolean) => {
    const p = countProblem(items.length - 1);
    if (p) return setNote(say("notApplied", { problem: problemText(say, p) }));
    const bound = bindingsIn(items[i])[0];
    if (bound && !asked) {
      focus.current = "[data-cms-remove-confirm]";
      setNote("");
      return setAsking(keys[i]!);
    }
    const title = titleOf(items[i]!, i);
    const said = bound ? say("removedBound", { item: title, path: bound.binding.$bind }) : say("removed", { item: title });
    const beside = keys[i + 1] ?? keys[i - 1];
    focus.current = beside ? `[data-cms-item-key="${beside}"] > div [data-cms-act="remove"]` : "[data-cms-add-item]";
    setAsking(null);
    setNote(s.canUndo ? `${said} ${say("undoHint")}` : said);
    put(items.filter((_, x) => x !== i), keys.filter((_, x) => x !== i), true);
  };
  const add = () => {
    const p = countProblem(items.length + 1);
    if (p) return setNote(say("notApplied", { problem: problemText(say, p) }));
    const last = items[items.length - 1];
    const form = last === undefined || isBinding(last) ? model.item : formOf(last);
    const fresh = initial(form.kind === "json" ? model.item.schema : form.schema, FIELD_DEFS) ?? null;
    const key = session.newKey();
    session.setOpen([...k, key], true);
    if (items.length >= FIRST_ITEMS) setAll(true);
    focus.current = `[data-cms-item-key="${key}"] :is(input, textarea, select)`;
    setNote("");
    put([...items, fresh], [...keys, key], true);
  };

  const visible = all ? items : items.slice(0, FIRST_ITEMS);
  const addButton = (
    <button type="button" data-cms-add-item={pathText(at)} style={{ ...button, alignSelf: "flex-start" }} onClick={add}>+ {say("addItem", { field: label })}</button>
  );
  return (
    <div ref={root} role="group" aria-label={label} data-cms-field={handleOf(at)} data-cms-list="" style={{ ...column, gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ ...caption, flex: 1 }}>{label} <span style={{ opacity: 0.8 }}>({say("itemCount", { count: items.length })})</span></span>
        <BindAction {...props} label={label} />
      </div>
      <Mark s={s} k={k} />
      <Hint id={undefined} text={hintOf(props)} />
      {visible.map((item, i) => {
        const key = keys[i]!;
        const kk = [...k, key];
        const form = formOf(item);
        const title = titleOf(item, i);
        const nested = isObject(item) && !isBinding(item);
        const open = session.isOpen(kk);
        const simple = !nested && !isBinding(item);
        const field: FieldProps = {
          s, name, at: [...at, i], path, k: kk, model: form, linkKey: props.linkKey, value: item, clearable: false, title: nested ? title : say("item", { number: i + 1 }), sample: itemSample,
          onChange: (next, now) => {
            if (next === undefined || same(next, item)) return;
            put(items.map((v, x) => (x === i ? next : v)), keys, now ?? false);
          },
        };
        const bodyId = `${s.uid}-${pathText([...at, i])}-body`;
        const keyed = (e: ReactKeyboardEvent) => {
          if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown") || (e.target as HTMLElement).tagName === "SELECT") return;
          e.preventDefault();
          e.stopPropagation();
          const act = (e.target as HTMLElement).getAttribute("data-cms-act") ?? "open";
          move(i, e.key === "ArrowUp" ? -1 : 1, act);
        };
        const act = (what: "up" | "down" | "remove", text: string, glyph: string, off: boolean, go: () => void) => (
          <button type="button" data-cms-act={what} aria-label={say(text as "moveUp", { item: title })} title={say(text as "moveUp", { item: title })} aria-disabled={off ? true : undefined} style={{ ...iconButton, opacity: off ? 0.4 : 1 }} onClick={go}>
            <span aria-hidden="true">{glyph}</span>
          </button>
        );
        return (
          <div key={key} data-cms-item={pathText([...at, i])} data-cms-item-key={key} style={itemBox}>
            <div style={{ display: "flex", gap: 2, alignItems: simple ? "flex-end" : "center", minWidth: 0 }} onKeyDown={keyed}>
              {nested ? (
                <button type="button" data-cms-act="open" aria-expanded={open} aria-controls={open ? bodyId : undefined} aria-label={say("open", { item: title })} style={{ ...iconButton, flex: 1, minWidth: 0, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} onClick={() => session.setOpen(kk, !open)}>
                  <span aria-hidden="true">{open ? "▾ " : "▸ "}</span>{title}
                </button>
              ) : (
                <div style={{ flex: 1, minWidth: 0 }}><Field {...field} s={{ ...s, allowBind: false }} /></div>
              )}
              {act("up", "moveUp", "↑", i === 0, () => move(i, -1, "up"))}
              {act("down", "moveDown", "↓", i === items.length - 1, () => move(i, 1, "down"))}
              {act("remove", "remove", "✕", false, () => remove(i, false))}
            </div>
            {asking === key ? (
              <div role="alert" style={problemStyle}>
                <div>{say("removeBound", { item: title, path: bindingsIn(item)[0]?.binding.$bind ?? "" })}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" data-cms-remove-confirm="" style={button} onClick={() => remove(i, true)}>{say("removeConfirm")}</button>
                  <button
                    type="button" style={button}
                    onClick={() => {
                      focus.current = `[data-cms-item-key="${key}"] > div [data-cms-act="remove"]`;
                      setAsking(null);
                    }}
                  >
                    {say("cancel")}
                  </button>
                </div>
              </div>
            ) : null}
            {nested && open ? <div id={bodyId} style={{ ...column, padding: "6px 2px 4px" }}>{form.kind === "object" ? <ObjectBody {...field} s={{ ...s, allowBind: false }} fields={form.fields} /> : <Field {...field} />}</div> : null}
          </div>
        );
      })}
      {visible.length < items.length ? <button type="button" style={{ ...button, alignSelf: "flex-start" }} onClick={() => setAll(true)}>{say("showAll", { count: items.length })}</button> : null}
      {addButton}
      <div role="status" style={{ ...hintStyle, minHeight: note ? undefined : 0 }}>{note}</div>
    </div>
  );
}

/** A list schema's own rules, without those for its items. */
function listRules(schema: Json): JsonObject {
  if (!isObject(schema)) return {};
  const variants = schema.anyOf ?? schema.oneOf;
  if (Array.isArray(variants)) return listRules(variants.find((v) => isObject(v) && v.type === "array") ?? {});
  return { ...(schema.minItems === undefined ? {} : { minItems: schema.minItems }), ...(schema.maxItems === undefined ? {} : { maxItems: schema.maxItems }) };
}

// ── small parts ──────────────────────────────────────────────────────────────

function Mark({ s, k }: { s: Shared; k: FieldKey }): ReactElement | null {
  return s.session.wasReplaced(k) ? <span data-cms-fixed={k[k.length - 1]} style={badge}>{s.say("fixed")}</span> : null;
}

function Hint({ id, text }: { id: string | undefined; text?: string }): ReactElement | null {
  return text ? <span id={id} style={hintStyle}>{text}</span> : null;
}

// The inline panel (NodeInspector) is dark and defines no --fcms-* of its own, hence the fallbacks.
const BORDER = "var(--fcms-border, var(--fancy-border-dark,#334155))";
const ACCENT = "var(--fcms-accent, var(--fancy-p-accent-400,#a78bfa))";
const FG = "var(--fcms-fg, var(--fancy-text-dark,#e2e8f0))";
const MUTED = "var(--fcms-muted, var(--fancy-text-muted-dark,#94a3b8))";
const FIELD_BG = "var(--fcms-input-bg, var(--fancy-input-dark,#0f172a))";
const column: CSSProperties = { display: "flex", flexDirection: "column", gap: 10, minWidth: 0 };
const caption: CSSProperties = { fontSize: 12, color: FG, minWidth: 0, overflowWrap: "anywhere" };
const hintStyle: CSSProperties = { fontSize: 11, lineHeight: 1.4, color: MUTED, overflowWrap: "anywhere" };
const input: CSSProperties = { width: "100%", minWidth: 0, boxSizing: "border-box", padding: "6px 8px", borderRadius: 6, border: `1px solid ${BORDER}`, background: FIELD_BG, color: FG, font: "inherit", fontSize: 13 };
const button: CSSProperties = { font: "inherit", fontSize: 12, padding: "4px 8px", borderRadius: 6, border: `1px solid ${BORDER}`, background: FIELD_BG, color: FG, cursor: "pointer" };
const iconButton: CSSProperties = { font: "inherit", fontSize: 13, minWidth: 26, minHeight: 28, padding: "4px 6px", border: 0, borderRadius: 6, background: "transparent", color: FG, cursor: "pointer" };
const itemBox: CSSProperties = { border: `1px solid ${BORDER}`, borderRadius: 6, padding: 4, minWidth: 0 };
const fieldset: CSSProperties = { ...column, border: 0, borderLeft: `2px solid ${BORDER}`, margin: 0, padding: "0 0 0 8px" };
const notice: CSSProperties = { ...column, gap: 6, fontSize: 12, color: FG, border: `1px solid ${BORDER}`, borderRadius: 6, padding: 8 };
const problemStyle: CSSProperties = { ...column, gap: 6, alignItems: "flex-start", fontSize: 12, lineHeight: 1.4, color: "var(--fcms-danger, var(--fancy-p-danger-300,#fca5a5))", overflowWrap: "anywhere" };
const badge: CSSProperties = { alignSelf: "flex-start", fontSize: 11, color: FG, border: `1px solid ${ACCENT}`, borderRadius: 999, padding: "1px 8px" };
