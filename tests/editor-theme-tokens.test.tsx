// @vitest-environment jsdom
/**
 * The editor's own interface reads the kit's `--fancy-*` tokens, so a theme pack
 * restyles it, and every fallback is the colour it painted before.
 *
 * The page being edited is content and is not covered here: its output must not
 * change with the host's theme.
 */
import { readdirSync, readFileSync } from "node:fs";
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { emptyDoc, type PageDoc } from "../src/document/types";
import { reduce } from "../src/document/reduce";
import { EditablePage } from "../src/editor/EditablePage";
import { Editor } from "../src/editor/Editor";
import { buildInsertOp } from "../src/editor/insert";
import { NodeInspector } from "../src/editor/NodeInspector";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** What CSS computes for `value` when only `tokens` are set. jsdom does not substitute var(). */
function resolve(value: string, tokens: Record<string, string> = {}): string {
  let out = value;
  // Innermost first, so a nested fallback is settled before the var() around it.
  const inner = /var\(\s*(--[\w-]+)\s*(?:,((?:[^()]|\([^()]*\))*))?\)/;
  for (let m = inner.exec(out); m; m = inner.exec(out)) {
    out = out.slice(0, m.index) + (tokens[m[1]!] ?? (m[2] ?? "").trim()) + out.slice(m.index + m[0].length);
  }
  return out;
}

const compact = (css: string) => css.replace(/\s+/g, "");

function mount(el: ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(el));
  return { host, unmount: () => { act(() => root.unmount()); host.remove(); } };
}

function docWith(kind: "icon" | "heading" | "button"): { doc: PageDoc; id: string } {
  const doc = emptyDoc("p");
  const { op, id } = buildInsertOp(doc, kind, null);
  return { doc: reduce(doc, op), id };
}

describe("Editor chrome variables", () => {
  const css = () => {
    const { host, unmount } = mount(<Editor value={emptyDoc("p")} />);
    const text = host.querySelector("style")!.textContent!;
    unmount();
    return text;
  };

  it("resolve to the released colours when no token is set", () => {
    const out = compact(resolve(css()));
    expect(out).toContain(
      compact(
        "color-scheme:dark;--fcms-bg:#0b0f19;--fcms-fg:#e5e7eb;--fcms-muted:#94a3b8;--fcms-border:#27272a;" +
          "--fcms-canvas:#0f141f;--fcms-input-bg:#111827;--fcms-row-fg:#cbd5e1;" +
          "--fcms-sel-bg:color-mix(in oklab, #8b5cf6 24%, transparent);--fcms-sel-fg:#ddd6fe;--fcms-drop:#ec4899;--fcms-danger:#fca5a5;",
      ),
    );
    expect(out).toContain(
      compact(
        "color-scheme:light;--fcms-bg:#ffffff;--fcms-fg:#0f172a;--fcms-muted:#64748b;--fcms-border:#e2e8f0;" +
          "--fcms-canvas:#f8fafc;--fcms-input-bg:#ffffff;--fcms-row-fg:#334155;--fcms-sel-bg:#ede9fe;--fcms-sel-fg:#5b21b6;" +
          "--fcms-drop:#db2777;--fcms-danger:#dc2626;",
      ),
    );
  });

  it("take the host's tokens", () => {
    const out = resolve(css(), {
      "--fancy-text-muted": "MUTED",
      "--fancy-text-muted-dark": "MUTED-DARK",
      "--fancy-text-soft": "SOFT",
      "--fancy-p-accent-500": "ACCENT",
    });
    expect(out).toContain("--fcms-muted:MUTED;");
    expect(out).toContain("--fcms-muted:MUTED-DARK;");
    expect(out).toContain("--fcms-row-fg:SOFT;");
    expect(out).toContain("color-mix(in oklab, ACCENT 24%, transparent)");
  });
});

const styles = (host: HTMLElement) =>
  [...host.querySelectorAll<HTMLElement>("[style]")].map((el) => el.getAttribute("style")!).join("\n");

describe("the on-page toolbar", () => {
  const read = () => {
    const { unmount } = mount(<EditablePage doc={docWith("heading").doc} />);
    // Ctrl+Shift reveals the bar.
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { ctrlKey: true, shiftKey: true })));
    act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Edit")!.click());
    const add = [...document.querySelectorAll("button")].find((b) => b.textContent!.includes("Element"))!;
    act(() => add.click());
    const bar = add.closest<HTMLElement>('div[style*="top: 12px"]')!;
    const out = {
      bar: bar.getAttribute("style")!,
      editing: bar.querySelector("button")!.getAttribute("style")!,
      open: add.getAttribute("style")!,
    };
    unmount();
    return out;
  };

  it("paints the released colours with no token, and the token when one is set", () => {
    const s = read();
    expect(resolve(s.bar)).toMatch(/background: ?#0f172a; color: ?#fff/);
    expect(resolve(s.editing)).toContain("#8b5cf6");
    expect(resolve(s.open)).toContain("#1e293b");

    const themed = { "--fancy-text-dark": "TEXT", "--fancy-p-accent-500": "ACCENT", "--fancy-surface-muted-dark": "OPEN" };
    expect(resolve(s.bar, themed)).toContain("color: TEXT");
    expect(resolve(s.editing, themed)).toContain("ACCENT");
    expect(resolve(s.open, themed)).toContain("OPEN");
  });
});

describe("the node inspector", () => {
  it("paints the released colours with no token, and the token when one is set", () => {
    const noop = () => {};
    // An icon has the icon fields; a button has the bindable property rows.
    const css = (["icon", "button"] as const)
      .map((kind) => {
        const { doc, id } = docWith(kind);
        const { host, unmount } = mount(
          <NodeInspector
            node={doc.nodes[id]!}
            fields={{ generated: false }}
            transform={{}}
            measured={{ w: 10, h: 10 }}
            onProps={noop}
            onStyle={noop}
            onLayout={noop}
            onTransform={noop}
            onRemove={noop}
            onClose={noop}
          />,
        );
        const out = styles(host);
        unmount();
        return out;
      })
      .join("\n");
    expect(resolve(css)).toMatch(/color: ?#64748b/);
    expect(resolve(css)).toMatch(/1px solid #94a3b8/);
    const themed = resolve(css, { "--fancy-text-muted-dark": "MUTED", "--fancy-border-dark": "BORDER" });
    expect(themed).toMatch(/color: ?MUTED/);
    expect(themed).not.toMatch(/#64748b|#94a3b8/);
  });
});

/**
 * Literals the editor keeps, and why. Each is removed from the source before the
 * scan, so a new literal anywhere else fails.
 */
const ALLOWED: Array<[file: string, literal: RegExp, why: string]> = [
  ["insert.ts", /style: \{[^\n]*\}/g, "the style a NEW NODE is saved with: page content"],
  ["EditablePage.tsx", /base\.color \?\? "#0f172a"/g, "the colour input's value for page content"],
  ["EditablePage.tsx", /\? v : "#ffffff"/g, "the colour input's value for page content"],
  ["NodeInspector.tsx", /base\.color \?\? "#0f172a"/g, "the colour input's value for page content"],
  ["NodeInspector.tsx", /\? v : "#ffffff"/g, "the colour input's value for page content"],
  ["NodeInspector.tsx", /placeholder="[^"]*"/g, "example CSS a person can type"],
  ["Inspector.tsx", /placeholder="[^"]*"/g, "example CSS a person can type"],
  ["EditablePage.tsx", /0 0 0 1px #fff|2px solid #fff/g, "a contrast halo: the marker sits on the page's own colours"],
  ["EditablePage.tsx", /accent-500,#8b5cf6\)", color: "#fff"/g, "text on the accent fill, white like the kit's accent Button"],
  ["*", /var\(--fcms-drop, #ec4899\)/g, "drop marker and guides: pink so it never reads as the accent selection; --fcms-drop overrides it"],
  ["Editor.tsx", /--fcms-drop:#(?:ec4899|db2777)/g, "the same marker's light and dark values"],
  ["*", /rgba\(0,\s*0,\s*0,\s*[\d.]+\)/g, "shadows"],
];

/** Literals left once comments and `var(--fancy-…, fallback)` are gone. */
function literals(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/var\(--fancy-[\w-]+,\s*(?:#[0-9a-f]+|[a-z]+\([^()]*\))\s*\)/gi, "TOKEN");
  return code.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(\s*\d/gi) ?? [];
}

describe("no colour literal in the editor's interface", () => {
  const files = readdirSync("src/editor", { recursive: true, encoding: "utf8" }).filter((name) => /[.]tsx?$/.test(name)).map((name) => ({ name, source: readFileSync(`src/editor/${name}`, "utf8") }));

  it("sees a literal, and accepts one inside a token", () => {
    expect(literals('a = "#64748b"')).toEqual(["#64748b"]);
    expect(literals('a = "var(--fancy-text-muted,#64748b)"')).toEqual([]);
  });

  it("outside the listed exceptions", () => {
    const found = files.flatMap(({ name, source }) => {
      const rest = ALLOWED.filter(([file]) => file === "*" || file === name).reduce((s, [, re]) => s.replace(re, ""), source);
      return literals(rest).map((c) => `${name}: ${c}`);
    });
    expect(found).toEqual([]);
  });

  it("and every exception is still used", () => {
    const unused = ALLOWED.filter(([file, re]) => !files.some((f) => (file === "*" || file === f.name) && f.source.search(re) >= 0));
    expect(unused.map(([file, re]) => `${file} ${re}`)).toEqual([]);
  });
});
