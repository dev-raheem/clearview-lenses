/**
 * A deliberately small Markdown subset for CMS pages, parsed to a typed tree and rendered as React
 * elements – never as raw HTML – so admin-entered content cannot inject scripts.
 *
 * Supported: ## / ### headings, paragraphs, "- " bullet lists, "1. " numbered lists,
 * **bold**, *italic*, [links](url) with http(s), mailto:, tel: or site-relative URLs.
 */
export type Inline = { type: "text"; value: string } | { type: "strong"; children: Inline[] } | { type: "em"; children: Inline[] } | { type: "link"; href: string; children: Inline[] };
export type Block = { type: "h2" | "h3" | "p"; children: Inline[] } | { type: "ul" | "ol"; items: Inline[][] };

export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) return href;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  if (href.startsWith("#")) return href;
  return null;
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pattern = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])|(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])/g;
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    const index = m.index ?? 0;
    if (index > last) out.push({ type: "text", value: text.slice(last, index) });
    if (m[1] !== undefined) out.push({ type: "strong", children: parseInline(m[1]) });
    else if (m[2] !== undefined && m[3] !== undefined) {
      const href = safeHref(m[3]);
      if (href) out.push({ type: "link", href, children: parseInline(m[2]) });
      else out.push({ type: "text", value: m[2] });
    } else if (m[4] !== undefined) out.push({ type: "em", children: parseInline(m[4]) });
    else if (m[5] !== undefined) out.push({ type: "em", children: parseInline(m[5]) });
    last = index + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

export function parseMarkdown(md: string): Block[] {
  const blocks: Block[] = [];
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  let para: string[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;

  const flushPara = () => {
    if (para.length) blocks.push({ type: "p", children: parseInline(para.join(" ")) });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: list.type, items: list.items.map(parseInline) });
    list = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      flushList();
      continue;
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (heading) {
      flushPara();
      flushList();
      blocks.push({ type: heading[1]!.length <= 2 ? "h2" : "h3", children: parseInline(heading[2]!) });
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(trimmed);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(trimmed);
    if (bullet || numbered) {
      flushPara();
      const type = bullet ? "ul" : "ol";
      if (!list || list.type !== type) {
        flushList();
        list = { type, items: [] };
      }
      list.items.push((bullet ?? numbered)![1]!);
      continue;
    }
    if (list) {
      // Continuation of the previous list item
      if (/^\s{2,}/.test(rawLine)) {
        list.items[list.items.length - 1] += ` ${trimmed}`;
        continue;
      }
      flushList();
    }
    para.push(trimmed);
  }
  flushPara();
  flushList();
  return blocks;
}

/** Plain-text excerpt for meta descriptions. */
export function markdownExcerpt(md: string, max = 160): string {
  const text = md
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`>]/g, "")
    .replace(/^\s*[-\d.)]+\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
