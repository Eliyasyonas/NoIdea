/**
 * Minimal, safe Markdown reader for backend AI text.
 *
 * The backend model may return Markdown. Nothing here produces HTML: the
 * result is a tree of plain data that React renders as elements, so no
 * injected markup can reach the page. Unsupported syntax is stripped instead
 * of being shown as raw symbols.
 */

export type InlineNode =
  | { kind: "text"; value: string }
  | { kind: "bold"; value: string }
  | { kind: "italic"; value: string }
  | { kind: "code"; value: string }
  | { kind: "link"; value: string; href: string | null };

export type BlockNode =
  | { kind: "heading"; level: 1 | 2 | 3; nodes: InlineNode[] }
  | { kind: "paragraph"; nodes: InlineNode[] }
  | { kind: "list"; ordered: boolean; items: InlineNode[][] }
  | { kind: "quote"; nodes: InlineNode[] }
  | { kind: "divider" }
  | { kind: "table"; header: InlineNode[][] | null; rows: InlineNode[][][] };

const INLINE_PATTERN = new RegExp(
  [
    "\\*\\*([^*]+?)\\*\\*", // bold
    "__([^_]+?)__", // bold
    "\\*([^*\\n]+?)\\*", // italic
    "(?<![A-Za-z0-9_])_([^_\\n]+?)_(?![A-Za-z0-9_])", // italic
    "`([^`\\n]+?)`", // inline code
    "~~([^~\\n]+?)~~", // strikethrough
    "\\[([^\\]\\n]+?)\\]\\(\\s*(?:<([^>\\s]+)>|([^\\s)]+))\\s*\\)", // link
  ].join("|"),
  "g",
);

const HEADING_PATTERN = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const BULLET_PATTERN = /^\s*[-*+•]\s+(.+)$/;
const ORDERED_PATTERN = /^\s*(\d{1,3})[.)]\s+(.+)$/;
const QUOTE_PATTERN = /^\s*>\s?(.*)$/;
const DIVIDER_PATTERN = /^\s*(?:[-*_]\s*){3,}$/;
const TABLE_SEPARATOR_PATTERN = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const HTML_TAG_PATTERN = /<\/?[A-Za-z][^>]*>/g;

function safeHref(target: string): string | null {
  const value = target.trim();
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  return null;
}

/**
 * Removes Markdown punctuation and raw HTML that survived tokenising.
 * `trim` is false for plain text runs so word spacing between inline nodes
 * survives ("SSH is " + **bold**).
 */
function cleanValue(value: string, trim: boolean): string {
  const out = value
    .replace(HTML_TAG_PATTERN, "")
    .replace(/`/g, "")
    .replace(/\*/g, "")
    .replace(/~~/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/[ \t]{2,}/g, " ");
  return trim ? out.trim() : out;
}

function escapeNormalization(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\\([\\`*_{}[\]()#+\-.!>])/g, "$1");
}

export function parseInline(input: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  const source = escapeNormalization(input ?? "");
  let cursor = 0;
  INLINE_PATTERN.lastIndex = 0;
  let match = INLINE_PATTERN.exec(source);
  while (match !== null) {
    const [full, boldA, boldB, italicA, italicB, code, strike, linkText, linkAngle, linkPlain] = match;
    if (match.index > cursor) {
      nodes.push({ kind: "text", value: cleanValue(source.slice(cursor, match.index), false) });
    }
    if (boldA !== undefined || boldB !== undefined) {
      nodes.push({ kind: "bold", value: cleanValue(boldA ?? boldB ?? "", true) });
    } else if (italicA !== undefined || italicB !== undefined) {
      nodes.push({ kind: "italic", value: cleanValue(italicA ?? italicB ?? "", true) });
    } else if (code !== undefined) {
      nodes.push({ kind: "code", value: cleanValue(code, true) });
    } else if (strike !== undefined) {
      nodes.push({ kind: "text", value: cleanValue(strike, true) });
    } else if (linkText !== undefined) {
      nodes.push({
        kind: "link",
        value: cleanValue(linkText, true),
        href: safeHref(linkAngle ?? linkPlain ?? ""),
      });
    } else {
      nodes.push({ kind: "text", value: cleanValue(full, false) });
    }
    cursor = match.index + full.length;
    match = INLINE_PATTERN.exec(source);
  }
  if (cursor < source.length) {
    nodes.push({ kind: "text", value: cleanValue(source.slice(cursor), false) });
  }
  return mergeTextNodes(
    nodes
      .map((node) => (node.kind === "text" ? node : { ...node, value: cleanValue(node.value, true) }))
      .filter((node) => node.value.length > 0),
  );
}

function mergeTextNodes(nodes: InlineNode[]): InlineNode[] {
  const merged: InlineNode[] = [];
  for (const node of nodes) {
    const last = merged[merged.length - 1];
    if (node.kind === "text" && last?.kind === "text") {
      last.value += node.value;
      continue;
    }
    merged.push(node.kind === "text" ? { ...node } : node);
  }
  return merged;
}

function isTableLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes("|") && trimmed.length > 1;
}

function splitTableRow(line: string): string[] {
  let value = line.trim();
  if (value.startsWith("|")) value = value.slice(1);
  if (value.endsWith("|")) value = value.slice(0, -1);
  return value.split("|").map((cell) => cell.trim());
}

/**
 * Reads AI text into styled blocks. Headings become headings, emphasis becomes
 * styled text, lists become lists, code becomes chips, links stay links, and
 * anything unsupported is dropped rather than printed.
 */
export function parseBlocks(input: string): BlockNode[] {
  const lines = (input ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  const paragraph: string[] = [];
  let index = 0;

  const flushParagraph = () => {
    const text = paragraph.join(" ").trim();
    paragraph.length = 0;
    if (text.length > 0) blocks.push({ kind: "paragraph", nodes: parseInline(text) });
  };

  while (index < lines.length) {
    const line = lines[index].trimEnd();
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      flushParagraph();
      index += 1;
      continue;
    }

    if (isTableLine(line)) {
      const tableLines: string[] = [];
      let probe = index;
      while (probe < lines.length && isTableLine(lines[probe])) {
        tableLines.push(lines[probe]);
        probe += 1;
      }
      const rows = tableLines
        .filter((row) => !TABLE_SEPARATOR_PATTERN.test(row))
        .map(splitTableRow);
      if (rows.length > 0) {
        flushParagraph();
        const [header, ...body] = rows;
        blocks.push({
          kind: "table",
          header: header.map((cell) => parseInline(cell)),
          rows: body.map((row) => row.map((cell) => parseInline(cell))),
        });
        index = probe;
        continue;
      }
    }

    const heading = HEADING_PATTERN.exec(line);
    if (heading) {
      flushParagraph();
      const level = Math.min(3, Math.max(1, heading[1].length)) as 1 | 2 | 3;
      blocks.push({ kind: "heading", level, nodes: parseInline(heading[2]) });
      index += 1;
      continue;
    }

    if (DIVIDER_PATTERN.test(trimmed)) {
      flushParagraph();
      blocks.push({ kind: "divider" });
      index += 1;
      continue;
    }

    const bullet = BULLET_PATTERN.exec(line);
    const ordered = ORDERED_PATTERN.exec(line);
    if (bullet || ordered) {
      flushParagraph();
      const isOrdered = Boolean(ordered);
      const items: InlineNode[][] = [];
      let probe = index;
      while (probe < lines.length) {
        const candidate = lines[probe];
        const nextBullet = BULLET_PATTERN.exec(candidate);
        const nextOrdered = ORDERED_PATTERN.exec(candidate);
        if (isOrdered && nextOrdered) {
          items.push(parseInline(nextOrdered[2]));
          probe += 1;
          continue;
        }
        if (!isOrdered && nextBullet) {
          items.push(parseInline(nextBullet[1]));
          probe += 1;
          continue;
        }
        break;
      }
      if (items.length > 0) {
        blocks.push({ kind: "list", ordered: isOrdered, items });
        index = probe;
        continue;
      }
    }

    const quote = QUOTE_PATTERN.exec(line);
    if (quote) {
      flushParagraph();
      const quoted: string[] = [];
      let probe = index;
      while (probe < lines.length) {
        const next = QUOTE_PATTERN.exec(lines[probe]);
        if (!next) break;
        quoted.push(next[1]);
        probe += 1;
      }
      const text = quoted.join(" ").trim();
      if (text.length > 0) blocks.push({ kind: "quote", nodes: parseInline(text) });
      index = probe;
      continue;
    }

    paragraph.push(trimmed);
    index += 1;
  }

  flushParagraph();
  return blocks;
}