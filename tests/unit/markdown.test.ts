import { describe, expect, it } from "vitest";
import { markdownExcerpt, parseInline, parseMarkdown, safeHref } from "@/lib/markdown";

describe("CMS markdown", () => {
  it("parses headings, paragraphs and lists", () => {
    const blocks = parseMarkdown("## Title\nFirst line\ncontinues\n\n- one\n- two\n\n1. a\n2. b\n### Sub");
    expect(blocks.map((b) => b.type)).toEqual(["h2", "p", "ul", "ol", "h3"]);
    expect(blocks[1]).toEqual({ type: "p", children: [{ type: "text", value: "First line continues" }] });
  });

  it("parses inline bold, italic and links", () => {
    expect(parseInline("a **b** *c* [d](/help)")).toEqual([
      { type: "text", value: "a " },
      { type: "strong", children: [{ type: "text", value: "b" }] },
      { type: "text", value: " " },
      { type: "em", children: [{ type: "text", value: "c" }] },
      { type: "text", value: " " },
      { type: "link", href: "/help", children: [{ type: "text", value: "d" }] },
    ]);
  });

  it("drops unsafe link targets", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref("data:text/html,x")).toBeNull();
    expect(safeHref("https://example.com")).toBe("https://example.com");
    expect(safeHref("mailto:a@b.in")).toBe("mailto:a@b.in");
    expect(parseInline("[click](javascript:alert(1))")[0]).toEqual({ type: "text", value: "click" });
  });

  it("treats HTML as plain text (rendered escaped by React)", () => {
    const blocks = parseMarkdown("<script>alert(1)</script>");
    expect(blocks).toEqual([{ type: "p", children: [{ type: "text", value: "<script>alert(1)</script>" }] }]);
  });

  it("creates plain-text excerpts", () => {
    expect(markdownExcerpt("## Hi\n**Bold** and [link](/x)", 50)).toBe("Hi Bold and link");
    expect(markdownExcerpt("word ".repeat(100), 20).endsWith("…")).toBe(true);
  });
});
