/** Which list item is which, two edits of one value, and what a JSON edit may not lose. */
import { describe, expect, it } from "vitest";
import { lostBinding, matchItems, merge, unsafeLink, type Value } from "../src/editor/fields/values";

const col = (key: string, label: unknown = "", more = {}) => ({ key, label, ...more }) as never;
const bind = (path: string) => ({ $bind: path, $params: { by: "month" }, $scope: { team: { $input: "team" } } });

describe("matchItems", () => {
  it.each<[string, unknown[], unknown[], number[]]>([
    ["an insert before", [col("a"), col("b")], [col("x"), col("a"), col("b")], [-1, 0, 1]],
    ["a move", [col("a"), col("b"), col("c")], [col("c"), col("a"), col("b")], [2, 0, 1]],
    ["an item edited elsewhere keeps its name", [col("a", "A"), col("b", "B")], [col("b", "B2"), col("a", "A")], [1, 0]],
    ["an item replaced by another in the same place", [col("a", "", { format: "date" })], [col("z", "", { format: "date" })], [-1]],
    ["equal items when one of them went away", ["x", "x"], ["x"], [-1]],
    ["equal items that all stayed", ["x", "y", "x"], ["y", "x", "x"], [1, 0, 2]],
    ["plain text edited in place", ["a", "b"], ["a", "c"], [0, -1]],
    ["no name, one part edited", [{ label: "Q1", value: 1 }], [{ label: "Q2", value: 1 }], [0]],
    ["no name and nothing left to recognise", [{ label: "" }], [{ label: "x" }], [-1]],
  ])("%s", (_n, prev, next, want) => expect(matchItems(prev, next)).toEqual(want));
});

describe("merge", () => {
  it("puts an edit on the item it was made on after an insert and a move", () => {
    const base: Value = [col("a", "A"), col("b", "B")];
    const mine: Value = [col("a", "A"), col("b", "mine")];
    expect(merge(base, mine, [col("x"), col("b", "B"), col("a", "A")])).toEqual({ value: [col("x"), col("b", "mine"), col("a", "A")] });
  });
  it("works for plain text items", () => expect(merge(["a", "b"], ["a", "bc"], ["x", "a", "b"])).toEqual({ value: ["x", "a", "bc"] }));
  it("keeps both sides' edits of one item", () => {
    expect(merge([col("a", "A", { format: "number" })], [col("a", "mine", { format: "number" })], [col("a", "A", { format: "percent" })])).toEqual({ value: [col("a", "mine", { format: "percent" })] });
  });
  it.each<[string, Value, Value, Value]>([
    ["the item is gone", [col("a"), col("b")], [col("a"), col("b", "mine")], [col("a")]],
    ["the item was replaced", [col("a")], [col("a", "mine")], [col("z")]],
    ["both edited the same part", [col("a", "A")], [col("a", "mine")], [col("a", "theirs")]],
    ["the person moved items", [col("a"), col("b")], [col("b"), col("a")], [col("a"), col("b"), col("c")]],
  ])("refuses when %s", (_n, base, mine, theirs) => expect(merge(base, mine, theirs)).toBeNull());
});

describe("lostBinding", () => {
  const before = [col("a", bind("d.a")), col("b", bind("d.b")), col("c")];
  it("lets items move with their bindings", () => expect(lostBinding(before, [before[2], before[1], before[0]])).toBeNull());
  it("lets other parts change", () => expect(lostBinding(before, [col("a", bind("d.a"), { format: "date" }), before[1]])).toBeNull());
  it.each<[string, unknown]>([
    ["removed", [col("a"), before[1]]],
    ["with only its path left", [col("a", { $bind: "d.a" }), before[1]]],
    ["handed to another item", [col("a", bind("d.b")), col("b", bind("d.a"))]],
    ["gone with its item", [before[1]]],
    ["gone with the list", null],
  ])("finds one %s", (_n, after) => expect(lostBinding(before, after)).toEqual([0, "label"]));
});

describe("unsafeLink", () => {
  it("finds a link at any depth, and only under link props", () => {
    expect(unsafeLink({ tabs: [{ title: "javascript:x", href: "/ok" }, { href: "java\nscript:alert(1)" }] }, "x")).toEqual(["tabs", 1, "href"]);
    expect(unsafeLink("data:image/png;base64,AAAA", "src")).toBeNull();
    expect(unsafeLink("data:text/html,x", "src")).toEqual([]);
    expect(unsafeLink("", "href")).toBeNull();
  });
});
