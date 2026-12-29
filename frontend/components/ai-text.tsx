import { useMemo, type ReactNode } from "react";
import { parseBlocks, parseInline, type InlineNode } from "@/lib/ai-markdown";
import { cn } from "@/components/ui";

function renderInline(nodes: InlineNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.kind) {
      case "bold":
        return (
          <strong key={key} className="ai-strong">
            {node.value}
          </strong>
        );
      case "italic":
        return (
          <em key={key} className="ai-em">
            {node.value}
          </em>
        );
      case "code":
        return (
          <code key={key} className="ai-code">
            {node.value}
          </code>
        );
      case "link":
        return node.href ? (
          <a
            key={key}
            href={node.href}
            target={node.href.startsWith("http") ? "_blank" : undefined}
            rel="noopener noreferrer"
            className="ai-link"
          >
            {node.value}
          </a>
        ) : (
          <span key={key} className="ai-code">
            {node.value}
          </span>
        );
      default:
        return <span key={key}>{node.value}</span>;
    }
  });
}

const HEADING_TAG = { 1: "h4", 2: "h5", 3: "h6" } as const;
const HEADING_CLASS = { 1: "ai-h1", 2: "ai-h2", 3: "ai-h3" } as const;

/**
 * Renders backend AI text as styled React elements. Never uses
 * dangerouslySetInnerHTML, so Markdown punctuation cannot leak as raw symbols
 * and no injected markup can run.
 */
export function AiText({
  text,
  className,
  dense = false,
}: {
  text: string;
  className?: string;
  dense?: boolean;
}) {
  const blocks = useMemo(() => parseBlocks(text), [text]);
  if (blocks.length === 0) return null;

  return (
    <div className={cn("ai-text", dense && "ai-text-dense", className)}>
      {blocks.map((block, index) => {
        const key = `block-${index}`;
        if (block.kind === "heading") {
          const Tag = HEADING_TAG[block.level];
          return (
            <Tag key={key} className={cn("ai-heading", HEADING_CLASS[block.level])}>
              {renderInline(block.nodes, key)}
            </Tag>
          );
        }
        if (block.kind === "paragraph") {
          return (
            <p key={key} className="ai-paragraph">
              {renderInline(block.nodes, key)}
            </p>
          );
        }
        if (block.kind === "quote") {
          return (
            <blockquote key={key} className="ai-quote">
              {renderInline(block.nodes, key)}
            </blockquote>
          );
        }
        if (block.kind === "divider") {
          return <hr key={key} className="ai-divider" />;
        }
        if (block.kind === "list") {
          const items = block.items.map((item, itemIndex) => (
            <li key={`${key}-item-${itemIndex}`} className="ai-list-item">
              <span className={block.ordered ? "ai-index" : "ai-bullet"} aria-hidden="true">
                {block.ordered ? itemIndex + 1 : ""}
              </span>
              <span className="ai-list-body">{renderInline(item, `${key}-item-${itemIndex}`)}</span>
            </li>
          ));
          return block.ordered ? (
            <ol key={key} className="ai-list">
              {items}
            </ol>
          ) : (
            <ul key={key} className="ai-list">
              {items}
            </ul>
          );
        }
        const header = block.header ? (
          <tr>
            {block.header.map((cell, cellIndex) => (
              <th key={`${key}-h-${cellIndex}`} scope="col" className="ai-table-cell">
                {renderInline(cell, `${key}-h-${cellIndex}`)}
              </th>
            ))}
          </tr>
        ) : null;
        return (
          <div key={key} className="ai-table-wrap">
            <table className="ai-table">
              {header ? <thead>{header}</thead> : null}
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={`${key}-r-${rowIndex}`}>
                    {row.map((cell, cellIndex) => (
                      <td key={`${key}-r-${rowIndex}-c-${cellIndex}`} className="ai-table-cell">
                        {renderInline(cell, `${key}-r-${rowIndex}-c-${cellIndex}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

/** Single-line variant for headlines, chips and short labels. */
export function AiInline({ text, className }: { text: string; className?: string }) {
  const nodes = useMemo(() => parseInline(text), [text]);
  return (
    <span className={cn("ai-inline", className)}>{renderInline(nodes, "inline")}</span>
  );
}