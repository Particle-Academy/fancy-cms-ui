import { useId, useState, type ChangeEvent, type CSSProperties, type ReactElement } from "react";
import type { PageDoc, StyleProps } from "../document/types";
import type { PageOp } from "../document/ops";
import type { InspectorDrafts, DraftField } from "./InspectorDrafts";
import { IconFields } from "./IconFields";
import { HeldElsewhere, PropFields } from "./fields/PropFields";
import { descriptionOf, type ElementDescription } from "./fields/descriptions";
import { fieldsEnabled, type InspectorFieldsOptions } from "./fields/labels";
import { FieldSession, readProp } from "./fields/session";
import { canonical, merge, type Value } from "./fields/values";

export interface InspectorProps {
  doc: PageDoc;
  selection: string | null;
  apply: (op: PageOp) => void;
  drafts?: InspectorDrafts;
  /** The islands the page renders with: their descriptions become fields too. */
  islands?: { [type: string]: ElementDescription };
  /** The fields built from element descriptions: turn them off, limit them, translate them. */
  fields?: InspectorFieldsOptions;
  /** The surrounding editor has undo, so messages may point at it. */
  canUndo?: boolean;
}

const label: CSSProperties = {
  display: "block",
  fontSize: 11,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  color: "var(--fcms-muted)",
  margin: "10px 0 4px",
};
const input: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "6px 8px",
  borderRadius: 6,
  border: "1px solid var(--fcms-border)",
  background: "var(--fcms-input-bg)",
  color: "var(--fcms-fg)",
  font: "inherit",
  fontSize: 13,
};

/**
 * Contextual property editor for the selected node. Every change is one op.
 *
 * Each `<label>` here is a SIBLING of its control rather than wrapping it, so
 * none of them were associated: clicking a label focused nothing and a screen
 * reader announced the panel as unlabelled boxes. (`NodeInspector` wraps its
 * controls, which associates them implicitly — these did not.)
 *
 * `htmlFor`/`id` fixes that, and `data-cms-field` gives each control the stable
 * handle the Human+ contract asks for so an agent addresses a field by name
 * instead of guessing at the DOM.
 */
export function Inspector({ doc, selection, apply, drafts, islands, fields, canUndo }: InspectorProps): ReactElement {
  // Before the early return — every hook must run on every render. fancy-flow
  // shipped a blank-editor crash by getting this wrong in the same shape of
  // component.
  const uid = useId();
  const fieldId = (key: string) => `${uid}-${key}`;

  const [session] = useState(() => new FieldSession());

  const node = selection ? doc.nodes[selection] : null;
  if (!node) {
    return (
      <div style={{ padding: 16, color: "var(--fcms-muted)", fontFamily: "system-ui, sans-serif", fontSize: 13 }}>
        <HeldElsewhere session={session} nodeId={null} options={fields} />
        Select an element to edit.
      </div>
    );
  }

  const nodeId = node.id;
  const imageSource = Object.prototype.hasOwnProperty.call(node.props, "asset") ? "asset" : "src";
  const bind = (name: string, read: (item: PageDoc["nodes"][string]) => string, op: (raw: string) => PageOp, numeric = false) => {
    const key = JSON.stringify([nodeId, name]);
    const field: DraftField = {
      key, label: `${nodeId} / ${name}`, op,
      read: (next) => { const item = next.nodes[nodeId]; return item ? read(item) : undefined; },
      canonical: numeric ? (raw) => String(Number(raw) || 0) : (raw) => raw,
    };
    const accepted = read(node);
    return {
      value: drafts ? drafts.value(key, accepted) : accepted,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        if (drafts) drafts.change(field, event.target.value); else apply(op(event.target.value));
      },
      onFocus: () => drafts?.focus(key),
      onBlur: () => drafts?.blur(key),
      onCompositionStart: () => drafts?.composition(key, true),
      onCompositionEnd: () => drafts?.composition(key, false),
    };
  };
  const prop = (key: string) => bind(key, (item) => typeof item.props[key] === "string" ? item.props[key] as string : "", (raw) => ({ t: "set_node_props", id: nodeId, patch: { [key]: raw } }));
  const style = (key: "background" | "color") => bind(key, (item) => item.style.base[key] ?? "", (raw) => ({ t: "set_style", id: nodeId, breakpoint: "base", patch: { [key]: raw } }));
  const description = fieldsEnabled(fields, node.type) ? descriptionOf(node.type, islands) : undefined;
  const propKey = (name: string) => JSON.stringify([nodeId, "props", name]);
  const generated = (name: string): DraftField => ({
    key: propKey(name), label: `${nodeId} / ${name}`,
    read: (next) => { const found = readProp(next, nodeId, name); return found ? canonical(found.value) : undefined; },
    op: (raw) => ({ t: "set_node_props", id: nodeId, patch: { [name]: JSON.parse(raw) as unknown } }),
    canonical: (raw) => canonical(JSON.parse(raw)),
    rebase: (raw, base, next) => {
      const merged = merge(base === "" ? undefined : JSON.parse(base) as Value, JSON.parse(raw) as Value, readProp(next, nodeId, name)?.value);
      return merged?.value === undefined ? null : JSON.stringify(merged.value);
    },
  });
  const length = (key: "fontSize" | "padding") => bind(key, (item) => item.style.base[key]?.value?.toString() ?? "", (raw) => ({ t: "set_style", id: nodeId, breakpoint: "base", patch: { [key]: { value: Number(raw) || 0, unit: "px" } } as Partial<StyleProps> }), true);

  return (
    <div style={{ overflow: "auto", padding: 16, fontFamily: "system-ui, sans-serif", height: "100%", boxSizing: "border-box" }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--fcms-fg)" }}>{node.type}</div>
      <div style={{ fontSize: 11, color: "var(--fcms-muted)", marginBottom: 8 }}>{node.id}</div>

      <HeldElsewhere session={session} nodeId={nodeId} options={fields} />
      {description ? (
        <PropFields
          node={node} description={description} options={fields} session={session} canUndo={canUndo}
          read={(name) => { const raw = drafts?.pending(propKey(name)); return raw === undefined ? readProp(doc, nodeId, name)?.value : JSON.parse(raw) as Value; }}
          commit={(name, value, now) => {
            if (!drafts) return apply({ t: "set_node_props", id: nodeId, patch: { [name]: value } });
            drafts.change(generated(name), JSON.stringify(value));
            if (now) drafts.blur(propKey(name));
          }}
          events={(name) => drafts ? {
            onFocus: () => drafts.focus(propKey(name)), onBlur: () => drafts.blur(propKey(name)),
            onCompositionStart: () => drafts.composition(propKey(name), true), onCompositionEnd: () => drafts.composition(propKey(name), false),
          } : {}}
        />
      ) : null}
      {node.type === "icon" ? <IconFields props={node.props} onChange={(patch) => apply({ t: "set_node_props", id: nodeId, patch })} /> : null}

      {node.type === "text" ? (
        <>
          <label style={label} htmlFor={fieldId("content")}>Content</label>
          <textarea
            id={fieldId("content")}
            data-cms-field="content"
            style={{ ...input, minHeight: 64, resize: "vertical" }}
            {...prop("content")}
          />
        </>
      ) : null}

      {node.type === "image" ? (
        <>
          <label style={label} htmlFor={fieldId(imageSource)}>{imageSource === "asset" ? "Image asset" : "Source"}</label>
          <input
            id={fieldId(imageSource)}
            data-cms-field={imageSource}
            style={input}
            {...prop(imageSource)}
          />
        </>
      ) : null}

      <label style={label} htmlFor={fieldId("background")}>Background</label>
      <input
        id={fieldId("background")}
        data-cms-field="background"
        style={input}
        placeholder="#ffffff | gradient | url(…)"
        {...style("background")}
      />

      <label style={label} htmlFor={fieldId("color")}>Text color</label>
      <input
        id={fieldId("color")}
        data-cms-field="color"
        style={input}
        placeholder="#0f172a"
        {...style("color")}
      />

      <label style={label} htmlFor={fieldId("fontSize")}>Font size (px)</label>
      <input
        id={fieldId("fontSize")}
        data-cms-field="fontSize"
        type="number"
        style={input}
        {...length("fontSize")}
      />

      <label style={label} htmlFor={fieldId("padding")}>Padding (px)</label>
      <input
        id={fieldId("padding")}
        data-cms-field="padding"
        type="number"
        style={input}
        {...length("padding")}
      />

      <label style={label} htmlFor={fieldId("opacity")}>Opacity</label>
      <input
        id={fieldId("opacity")}
        data-cms-field="opacity"
        type="number"
        step="0.1"
        min="0"
        max="1"
        style={input}
        {...bind("opacity", (item) => item.style.base.opacity?.toString() ?? "", (raw) => ({ t: "set_style", id: nodeId, breakpoint: "base", patch: { opacity: Number(raw) } }), true)}
      />
    </div>
  );
}
