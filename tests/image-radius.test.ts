import { describe, expect, it } from "vitest";
import type { PageDoc } from "../src";
import { emitDocCss } from "../src/render/css";

describe("a radius on an image node", () => {
  it("reaches the picture, not only its wrapper", () => {
    const doc = {
      id: "page",
      v: 1,
      seq: 1,
      meta: { title: "Page", slug: "/", scrollMode: "smooth" },
      theme: { name: "default" },
      breakpoints: ["base", "md", "lg"],
      nodes: {
        photo: {
          id: "photo",
          type: "image",
          parent: null,
          order: "a0",
          props: { src: "/photo.jpg", alt: "A photo" },
          style: { base: { radius: { value: 24, unit: "px" } } },
        },
      },
    } as unknown as PageDoc;
    const css = emitDocCss(doc);

    // The radius is written on the wrapper, which does not clip its child,
    // so the picture must take the radius itself.
    expect(css).toMatch(/\[data-cms="photo"\][^{]*\{[^}]*border-radius: 24px;/);
    const rule = /:where\(\[data-cms\] > img\) \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("border-radius: inherit;");
  });
});
