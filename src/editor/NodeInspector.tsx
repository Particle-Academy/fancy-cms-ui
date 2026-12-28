import { useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { isBinding, type Binding, type LayoutMode, type Length, type Node, type StyleProps } from "../document/types";
import type { NodeTransform } from "./EditablePage";
import { IconFields } from "./IconFields";
import { HeldElsewhere, PropFields } from "./fields/PropFields";
import { descriptionOf, type ElementDescription } from "./fields/descriptions";
import { fieldsEnabled, type InspectorFieldsOptions } from "./fields/labels";
import { FieldSession } from "./fields/session";
import type { Value } from "./fields/values";

export interface NodeInspectorProps {
  node: Node;
  /** The currently-applied transform for this node (sampled from the active keyframe). */
  transform: NodeTransform;
  /** Live measured size, used as the placeholder when width/height are still "auto". */
  measured: { w: number; h: number };
  /** Patch the node's props (commits through the op-spine → undoable). */
  onProps: (patch: Record<string, unknown>) => void;
  /** Patch the node's base style. */
  onStyle: (patch: Partial<StyleProps>) => void;
  /** Set how a container arranges its children (free / stack / grid). */
  onLayout?: (layout: LayoutMode | undefined) => void;
  /** Commit a transform (position / size / opacity / scale / rotate) into the active keyframe. */
  onTransform: (t: NodeTransform) => void;
  onRemove: () => void;
  onClose: () => void;
  /** The islands the page renders with: their descriptions become fields too. */
  islands?: { [type: string]: ElementDescription };
  /** The fields built from element descriptions: turn them off, limit them, translate them. */
  fields?: InspectorFieldsOptions;
  /** Keeps unfinished edits while this panel is closed. Default: they last as long as the panel. */
  session?: FieldSession;
}

const CONTAINER_TYPES = new Set(["section", "frame", "stack", "grid", "shape", "card", "device"]);

/**
 * The on-page element Inspector — a docked properties panel shown while a node
 * is selected in EditMode. Where the floating toolbar handles quick text tweaks,
 * this is the full surface: content, element-specific props (a button's label /
 * link / variant, an image's src / alt, …), exact position + size, and the style
 * box. Every control writes through the op-spine or the active keyframe, so edits
 * are undoable and animatable.
 */
export function NodeInspector({
  node,
  transform,
  measured,
  onProps,
  onStyle,
  onLayout,
  onTransform,
  onRemove,
  onClose,
  islands,
  fields,
  session: kept,
}: NodeInspectorProps): ReactElement {
  const [own] = useState(() => new FieldSession());
  const session = kept ?? own;
  const description = fieldsEnabled(fields, node.type) ? descriptionOf(node.type, islands) : undefined;
  const base = node.style.base ?? {};
  const setT = (patch: Partial<NodeTransform>) => onTransform({ ...transform, ...patch });

  // Props rendered with a bespoke control; everything else falls through to the
  // generic key/value editor so any addon's props get controls for free.
  // Bound text cannot be typed on the page, so its binding is listed here.
  const handled = new Set(["content", "label", "html"].filter((k) => !isBinding(node.props[k])));
  if (node.type === "icon") for (const key of ["name", "decorative"]) handled.add(key);
  // Described props have a field of their own.
  for (const key of Object.keys((description?.props.properties ?? {}) as object)) handled.add(key);
  const extraKeys = Object.keys(node.props).filter(
    (k) => !handled.has(k) && (["string", "number", "boolean"].includes(typeof node.props[k]) || isBinding(node.props[k])),
  );

  return (
    <div style={panel} onPointerDown={(e) => e.stopPropagation()}>
      <div style={headRow}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <strong style={{ fontSize: 12, textTransform: "capitalize" }}>{node.type}</strong>
          <span style={{ fontSize: 10, opacity: 0.5, fontFamily: "ui-monospace, monospace", overflow: "hidden", textOverflow: "ellipsis" }}>
            {node.id}
          </span>
        </div>
        <span style={{ flex: 1 }} />
        <button type="button" style={{ ...iconBtn, color: "var(--fcms-danger, var(--fancy-p-danger-300,#fca5a5))" }} title="Delete element" onClick={onRemove}>🗑</button>
        <button type="button" style={iconBtn} title="Close" onClick={onClose}>✕</button>
      </div>

      <div style={body}>
        {node.type === "icon" ? <IconFields props={node.props} onChange={onProps} /> : null}
        <HeldElsewhere session={session} nodeId={node.id} options={fields} />
        {description ? (
          <PropFields
            key={node.id} node={node} description={description} options={fields} session={session} canUndo allowBind
            read={(name) => (Object.prototype.hasOwnProperty.call(node.props, name) ? node.props[name] as Value : undefined)}
            commit={(name, value) => onProps({ [name]: value })}
          />
        ) : null}
        {!description && ("content" in node.props || node.type === "richtext") && !isBinding(node.type === "richtext" ? node.props.html : node.props.content) ? (
          <p style={{ fontSize: 11, color: "var(--fcms-muted, var(--fancy-text-muted-dark,#94a3b8))", margin: "0 0 12px", lineHeight: 1.45, paddingBottom: 12, borderBottom: "1px solid var(--fcms-border, var(--fancy-border-dark,#1e293b))" }}>
            ✎ Edit the text <strong>directly on the page</strong> — click in and type. This panel is for layout, style, and bindings.
          </p>
        ) : null}

        {!description && "label" in node.props && !isBinding(node.props.label) && node.type !== "icon" ? (
          <Group label="Label">
            <input style={input} value={String(node.props.label ?? "")} onChange={(e) => onProps({ label: e.target.value })} />
          </Group>
        ) : null}

        {extraKeys.length ? (
          <Group label="Properties">
            {extraKeys.map((k) => (
              <PropField key={k} name={k} value={node.props[k]} onChange={(v) => onProps({ [k]: v })} />
            ))}
          </Group>
        ) : null}

        <Group label="Position & size">
          <Row>
            <Num label="X" value={transform.x} placeholder="0" onChange={(v) => setT({ x: v })} />
            <Num label="Y" value={transform.y} placeholder="0" onChange={(v) => setT({ y: v })} />
          </Row>
          <Row>
            <Num label="W" value={transform.w} placeholder={`${Math.round(measured.w)}`} onChange={(v) => setT({ w: v })} />
            <Num label="H" value={transform.h} placeholder={`${Math.round(measured.h)}`} onChange={(v) => setT({ h: v })} />
          </Row>
          <Row>
            <Num label="Scale" value={transform.scale} placeholder="1" step={0.05} onChange={(v) => setT({ scale: v })} />
            <Num label="Rotate" value={transform.rotate} placeholder="0" onChange={(v) => setT({ rotate: v })} />
          </Row>
          <Row>
            <Num label="Opacity" value={transform.opacity} placeholder="1" min={0} max={1} step={0.05} onChange={(v) => setT({ opacity: v })} />
            <button type="button" style={{ ...miniBtn, alignSelf: "end" }} onClick={() => onTransform({})} title="Clear transform">Reset</button>
          </Row>
        </Group>

        {!CONTAINER_TYPES.has(node.type) ? (
          <Group label="Text">
            <Row>
              <Color label="Color" value={base.color ?? "#0f172a"} onChange={(v) => onStyle({ color: v })} />
              <Num label="Size" value={base.fontSize?.value} placeholder="16" onChange={(v) => onStyle({ fontSize: v == null ? undefined : len(v) })} />
            </Row>
            <Row>
              <Sel
                label="Weight"
                value={String(base.fontWeight ?? "")}
                options={[["", "—"], ["400", "Regular"], ["500", "Medium"], ["600", "Semibold"], ["700", "Bold"], ["800", "Heavy"]]}
                onChange={(v) => onStyle({ fontWeight: v ? Number(v) : undefined })}
              />
              <Sel
                label="Align"
                value={base.textAlign ?? ""}
                options={[["", "—"], ["left", "Left"], ["center", "Center"], ["right", "Right"], ["justify", "Justify"]]}
                onChange={(v) => onStyle({ textAlign: (v || undefined) as StyleProps["textAlign"] })}
              />
            </Row>
          </Group>
        ) : null}

        <Group label="Box">
          <Row>
            <Color label="Background" value={hex(base.background)} onChange={(v) => onStyle({ background: v })} />
            <Num label="Radius" value={base.radius?.value} placeholder="0" onChange={(v) => onStyle({ radius: v == null ? undefined : len(v) })} />
          </Row>
          <Row>
            <Num label="Padding" value={base.padding?.value} placeholder="0" onChange={(v) => onStyle({ padding: v == null ? undefined : len(v) })} />
            <Num label="Margin" value={base.margin?.value} placeholder="0" onChange={(v) => onStyle({ margin: v == null ? undefined : len(v) })} />
          </Row>
          <Row>
            <Txt label="Border" value={base.border ?? ""} placeholder="1px solid #e2e8f0" onChange={(v) => onStyle({ border: v || undefined })} />
          </Row>
        </Group>

        {CONTAINER_TYPES.has(node.type) ? (
          <Group label="Layout">
            <Row>
              <Sel
                label="Mode"
                value={node.layout ?? "free"}
                options={[["free", "Free"], ["stack", "Stack"], ["grid", "Grid"]]}
                onChange={(v) => onLayout?.(v as LayoutMode)}
              />
              <Num label="Gap" value={base.gap?.value} placeholder="0" onChange={(v) => onStyle({ gap: v == null ? undefined : len(v) })} />
            </Row>
            <Row>
              <Sel
                label="Align"
                value={base.align ?? ""}
                options={[["", "—"], ["start", "Start"], ["center", "Center"], ["end", "End"], ["stretch", "Stretch"]]}
                onChange={(v) => onStyle({ align: (v || undefined) as StyleProps["align"] })}
              />
              <Sel
                label="Justify"
                value={base.justify ?? ""}
                options={[["", "—"], ["start", "Start"], ["center", "Center"], ["end", "End"], ["between", "Between"], ["around", "Around"]]}
                onChange={(v) => onStyle({ justify: (v || undefined) as StyleProps["justify"] })}
              />
            </Row>
          </Group>
        ) : null}
      </div>
    </div>
  );
}

// ── Small controls ───────────────────────────────────────────────────────────

function Group({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingBottom: 12, marginBottom: 12, borderBottom: "1px solid var(--fcms-border, var(--fancy-border-dark,#1e293b))" }}>
      <span style={{ fontSize: 10, letterSpacing: "0.06em", textTransform: "uppercase", opacity: 0.5 }}>{label}</span>
      {children}
    </div>
  );
}

function Row({ children }: { children: ReactNode }): ReactElement {
  return <div style={{ display: "flex", gap: 8 }}>{children}</div>;
}

function PropField({ name, value, onChange }: { name: string; value: unknown; onChange: (v: unknown) => void }): ReactElement {
  const bound = isBinding(value);
  // A 🔗 toggle flips any prop between a literal value and a data binding.
  const link = (
    <button
      type="button"
      title={bound ? "Unbind (use a literal value)" : "Bind to data (e.g. item.name)"}
      onClick={() => onChange(bound ? "" : ({ $bind: "" } satisfies Binding))}
      style={{ background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: 11, color: bound ? "var(--fcms-accent, var(--fancy-p-accent-400,#a78bfa))" : "var(--fcms-muted, var(--fancy-text-muted-dark,#64748b))" }}
    >
      🔗
    </button>
  );

  if (bound) {
    return (
      <label style={field}>
        <span style={{ ...fieldLabel, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {name} {link}
        </span>
        <input style={{ ...input, borderColor: "var(--fcms-accent, var(--fancy-p-accent-600,#7c3aed))" }} placeholder="data path · e.g. item.name" value={(value as Binding).$bind} onChange={(e) => onChange({ ...(value as Binding), $bind: e.target.value } satisfies Binding)} />
      </label>
    );
  }
  if (typeof value === "boolean") {
    return (
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
        <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
        <span style={{ textTransform: "capitalize", flex: 1 }}>{name}</span>
        {link}
      </label>
    );
  }
  if (name === "variant") {
    return <Sel label={name} value={String(value ?? "")} options={[["primary", "Primary"], ["ghost", "Ghost"], ["outline", "Outline"]]} onChange={onChange} />;
  }
  const isNum = typeof value === "number";
  return (
    <label style={field}>
      <span style={{ ...fieldLabel, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {name} {link}
      </span>
      <input
        style={input}
        type={isNum ? "number" : "text"}
        value={String(value ?? "")}
        onChange={(e) => onChange(isNum ? Number(e.target.value) : e.target.value)}
      />
    </label>
  );
}

function Num({ label, value, placeholder, onChange, step, min, max }: { label: string; value?: number; placeholder?: string; onChange: (v: number | undefined) => void; step?: number; min?: number; max?: number }): ReactElement {
  return (
    <label style={field}>
      <span style={fieldLabel}>{label}</span>
      <input
        style={input}
        type="number"
        step={step}
        min={min}
        max={max}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
      />
    </label>
  );
}

function Txt({ label, value, placeholder, onChange }: { label: string; value: string; placeholder?: string; onChange: (v: string) => void }): ReactElement {
  return (
    <label style={field}>
      <span style={fieldLabel}>{label}</span>
      <input style={input} type="text" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }): ReactElement {
  return (
    <label style={field}>
      <span style={fieldLabel}>{label}</span>
      <input style={{ ...input, padding: 2, height: 30 }} type="color" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Sel({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (v: string) => void }): ReactElement {
  return (
    <label style={field}>
      <span style={fieldLabel}>{label}</span>
      <select style={input} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </label>
  );
}

const len = (value: number): Length => ({ value, unit: "px" });
const hex = (v: string | undefined): string => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : "#ffffff");

// ── Styles ───────────────────────────────────────────────────────────────────

const Z = 2147483000;
const panel: CSSProperties = {
  position: "fixed",
  top: 60,
  right: 12,
  bottom: 96,
  width: 264,
  display: "flex",
  flexDirection: "column",
  background: "var(--fancy-surface-dark,#0b1220)",
  color: "var(--fancy-text-dark,#e2e8f0)",
  border: "1px solid var(--fancy-border-dark,#1e293b)",
  borderRadius: 12,
  boxShadow: "0 18px 48px -16px rgba(0,0,0,0.6)",
  zIndex: Z + 2,
  fontFamily: "system-ui, sans-serif",
  overflow: "hidden",
};
const headRow: CSSProperties = { display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderBottom: "1px solid var(--fcms-border, var(--fancy-border-dark,#1e293b))" };
const body: CSSProperties = { padding: 12, overflowY: "auto" };
const field: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 0 };
const fieldLabel: CSSProperties = { fontSize: 10, opacity: 0.6 };
const input: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "var(--fancy-input-dark,#0f172a)",
  color: "var(--fancy-text-dark,#e2e8f0)",
  border: "1px solid var(--fancy-border-dark,#334155)",
  borderRadius: 6,
  padding: "5px 7px",
  font: "inherit",
  fontSize: 12,
};
const iconBtn: CSSProperties = { background: "transparent", border: "none", color: "var(--fancy-text-dark,#e2e8f0)", cursor: "pointer", fontSize: 13, padding: 4, borderRadius: 6 };
const miniBtn: CSSProperties = { font: "inherit", fontSize: 11, color: "var(--fancy-text-dark,#e2e8f0)", background: "var(--fancy-surface-muted-dark,#334155)", border: "1px solid var(--fancy-border-dark,#475569)", borderRadius: 6, padding: "5px 10px", cursor: "pointer" };
