import Link from "next/link";
import { parseMarkdown, type Inline } from "@/lib/markdown";
import { cn } from "@/lib/utils";

function renderInline(nodes: Inline[], keyPrefix = ""): React.ReactNode[] {
  return nodes.map((n, i) => {
    const key = `${keyPrefix}${i}`;
    switch (n.type) {
      case "text":
        return n.value;
      case "strong":
        return <strong key={key}>{renderInline(n.children, `${key}-`)}</strong>;
      case "em":
        return <em key={key}>{renderInline(n.children, `${key}-`)}</em>;
      case "link":
        return n.href.startsWith("/") || n.href.startsWith("#") ? (
          <Link key={key} href={n.href}>
            {renderInline(n.children, `${key}-`)}
          </Link>
        ) : (
          <a key={key} href={n.href} {...(n.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}>
            {renderInline(n.children, `${key}-`)}
          </a>
        );
    }
  });
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const blocks = parseMarkdown(source);
  return (
    <div className={cn("prose-cv", className)}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case "h2":
            return <h2 key={i}>{renderInline(b.children)}</h2>;
          case "h3":
            return <h3 key={i}>{renderInline(b.children)}</h3>;
          case "p":
            return <p key={i}>{renderInline(b.children)}</p>;
          case "ul":
            return (
              <ul key={i}>
                {b.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={i}>
                {b.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </ol>
            );
        }
      })}
    </div>
  );
}
