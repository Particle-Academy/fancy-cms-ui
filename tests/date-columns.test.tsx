/**
 * Date and one-line table columns: the React half of the shared spec.
 * `tests/fixtures/date-columns.json` is byte-identical in
 * particle-academy/fancy-cms, whose suite makes the same checks.
 *
 * Everything runs under time zones on both sides of UTC: a calendar date that
 * went through a JavaScript Date would move by a day in one of them.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CmsPage } from "../src/react/CmsPage";
import { emptyDoc, type Node, type PageDoc, type PageMeta } from "../src/document/types";
import { reduce } from "../src/document/reduce";
import { BASE_CSS, emitDocCss } from "../src/render/css";
import { INFOGRAPHIC_CSS, NOWRAP_CSS } from "../src/render/infographics";
import { dateInstant, dateLocale, dateStyle, formatDate, type DateLocale, type DateStyle } from "../src/render/date-format";
import { BUILTIN_ISLAND_CATALOGUE } from "../src/islands/catalogue";

interface Case {
  name: string;
  meta: Partial<PageMeta>;
  nodes: Node[];
  data: Record<string, unknown>;
  html: string;
}
interface Fixture {
  formats: [string, DateStyle, DateLocale, string][];
  notDates: unknown[];
  locales: [unknown, DateLocale][];
  chronological: string[];
  nowrapCss: string;
  cases: Case[];
}
const fixturePath = resolve(__dirname, "fixtures/date-columns.json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as Fixture;

function doc(nodes: Node[], meta: Partial<PageMeta> = {}): PageDoc {
  const d = emptyDoc("dates");
  return { ...d, meta: { ...d.meta, ...meta }, nodes: Object.fromEntries(nodes.map((n) => [n.id, n])) };
}
const compareDates = (a: string, b: string): number => {
  const [x, y] = [dateInstant(a)!, dateInstant(b)!];
  return x[0] - y[0] || x[1] - y[1];
};
const table = (columns: unknown): Node => ({ id: "t", type: "table", parent: null, order: "a", props: { columns, rows: [] } as Node["props"], style: { base: {} } });

describe.each(["Pacific/Kiritimati", "America/Los_Angeles", "UTC"])("in %s", (zone) => {
  const before = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = zone;
  });
  afterAll(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  it("really runs in that zone", () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe({ "Pacific/Kiritimati": -840, "America/Los_Angeles": 480, UTC: 0 }[zone]);
  });

  it("prints every shared date in every language and style", () => {
    for (const [value, style, locale, text] of fixture.formats) expect(formatDate(value, style, locale), `${value} ${style} ${locale}`).toBe(text);
    const covered = new Set(fixture.formats.map(([v, s, l]) => `${l} ${s} ${v.slice(5, 7)}`));
    expect(covered.size).toBe(5 * 3 * 12);
  });

  it("takes nothing else for a date", () => {
    for (const value of fixture.notDates) {
      expect(formatDate(value, "medium", "en"), JSON.stringify(value)).toBeNull();
      expect(dateInstant(value), JSON.stringify(value)).toBeNull();
    }
  });

  it("orders dates and date-times by time", () => {
    const shuffled = [...fixture.chronological].reverse();
    expect(shuffled.sort((a, b) => compareDates(a, b))).toEqual(fixture.chronological);
    expect(compareDates("2026-12-03", "2026-12-03T00:00:00Z")).toBe(0);
    expect(compareDates("2026-12-03T10:00:00.5Z", "2026-12-03T11:00:00.500+01:00")).toBe(0);
  });

  it.each(fixture.cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    expect(renderToStaticMarkup(<CmsPage doc={doc(c.nodes, c.meta)} data={c.data} includeStyles={false} />)).toBe(c.html);
  });
});

describe("page language", () => {
  it("reads the language of a tag and falls back to English", () => {
    for (const [raw, locale] of fixture.locales) expect(dateLocale(raw), JSON.stringify(raw)).toBe(locale);
  });

  it("falls back to the medium style", () => {
    expect(["short", "medium", "long", "full", undefined, null, 1, "constructor"].map(dateStyle)).toEqual(["short", "medium", "long", "medium", "medium", "medium", "medium", "medium"]);
  });

  it("is set with set_meta and changes dates only", () => {
    const c = fixture.cases[1]!;
    const english = doc(c.nodes);
    const german = reduce(english, { t: "set_meta", patch: { locale: "de-AT" } });
    const html = (d: PageDoc) => renderToStaticMarkup(<CmsPage doc={d} data={c.data} includeStyles={false} />);
    expect(html(german)).toContain("3. Dezember 2026");
    expect(html(english)).toContain("December 3, 2026");
    for (const d of [german, english]) expect(html(d)).toContain("€1,234.50");
  });

  it("does not need a meta record", () => {
    const { meta: _meta, ...bare } = doc(fixture.cases[0]!.nodes);
    expect(renderToStaticMarkup(<CmsPage doc={bare as PageDoc} data={fixture.cases[0]!.data} includeStyles={false} />)).toBe(fixture.cases[0]!.html);
  });
});

describe("the one-line rule", () => {
  it("is the shared block, sent only when a column can use it", () => {
    expect(NOWRAP_CSS).toBe(fixture.nowrapCss);
    const plain = `${BASE_CSS}\n\n${INFOGRAPHIC_CSS}\n`;
    const withRule = `${BASE_CSS}\n\n${INFOGRAPHIC_CSS}\n\n${NOWRAP_CSS}\n`;
    const sends = [[{ key: "a", format: "date" }], [{ key: "a" }, { key: "b", nowrap: true }], { $bind: "columns" }, [{ $bind: "column" }, { key: "b", format: "date", nowrap: "no" }]];
    const omits = [[{ key: "a" }], [{ key: "a", format: "number" }], [{ key: "a", format: "date", nowrap: false }], [{ format: "date" }], undefined, "date", [null, "date"]];
    for (const columns of sends) expect(emitDocCss(doc([table(columns)])), JSON.stringify(columns)).toBe(withRule);
    for (const columns of omits) expect(emitDocCss(doc([table(columns)])), JSON.stringify(columns)).toBe(plain);
    expect(emitDocCss(doc([{ ...table([{ key: "a", format: "date" }]), type: "kpi" }]))).toBe(plain);
  });
});

describe("the catalogue", () => {
  it("offers the date format to table columns and nowhere else", () => {
    const types = BUILTIN_ISLAND_CATALOGUE.types as unknown as Record<string, { props: { properties: Record<string, { items: { properties: Record<string, unknown> } }> } }>;
    expect(types.table!.props.properties.columns!.items.properties).toMatchObject({
      format: { enum: ["number", "currency", "percent", "date"] },
      dateStyle: { enum: ["short", "medium", "long"] },
      nowrap: { type: "boolean" },
    });
    expect((BUILTIN_ISLAND_CATALOGUE.$defs.format as { enum: string[] }).enum).toEqual(["number", "currency", "percent"]);
  });
});

const theirs = resolve(__dirname, "../../fancy-cms/tests/fixtures/date-columns.json");
it.runIf(existsSync(theirs))("the shared spec matches the PHP copy", () => {
  expect(readFileSync(theirs, "utf8")).toBe(readFileSync(fixturePath, "utf8"));
});
