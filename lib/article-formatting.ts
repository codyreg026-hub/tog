export type ArticleInlineNode =
  | { type: "text"; value: string }
  | { type: "bold" | "italic" | "underline"; children: ArticleInlineNode[] }
  | { type: "link"; label: ArticleInlineNode[]; href: string };

export type ArticleBlock =
  | { type: "paragraph"; children: ArticleInlineNode[] }
  | { type: "h2"; children: ArticleInlineNode[] }
  | { type: "h3"; children: ArticleInlineNode[] }
  | { type: "unordered-list"; items: ArticleInlineNode[][] }
  | { type: "ordered-list"; items: ArticleInlineNode[][] };

export type RichArticleTag =
  | "h2"
  | "h3"
  | "p"
  | "strong"
  | "em"
  | "u"
  | "ul"
  | "ol"
  | "li"
  | "a"
  | "br";

export type RichArticleNode =
  | { type: "text"; value: string }
  | {
      type: "element";
      tag: RichArticleTag;
      href?: string;
      children: RichArticleNode[];
    };

const ALLOWED_ARTICLE_TAGS = new Set<RichArticleTag>([
  "h2",
  "h3",
  "p",
  "strong",
  "em",
  "u",
  "ul",
  "ol",
  "li",
  "a",
  "br",
]);
const DROP_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "svg",
  "math",
  "template",
  "noscript",
]);

export function safeArticleHref(value: string): string | null {
  const normalized = value.trim();
  if (
    normalized.startsWith("/") &&
    !normalized.startsWith("//") &&
    !normalized.includes("\\") &&
    !/[\u0000-\u001f]/.test(normalized)
  ) {
    return normalized;
  }
  try {
    const url = new URL(normalized);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(value: string): string {
  return value.replace(
    /&(#(?:x[0-9a-f]+|\d+)|amp|lt|gt|quot|apos|nbsp);/gi,
    (entity, name: string) => {
      if (name[0] === "#") {
        const isHex = name[1]?.toLowerCase() === "x";
        const codePoint = Number.parseInt(name.slice(isHex ? 2 : 1), isHex ? 16 : 10);
        if (
          Number.isInteger(codePoint) &&
          codePoint > 0 &&
          codePoint <= 0x10ffff &&
          !(codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) {
          return String.fromCodePoint(codePoint);
        }
        return entity;
      }
      switch (name.toLowerCase()) {
        case "amp":
          return "&";
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "quot":
          return '"';
        case "apos":
          return "'";
        case "nbsp":
          return "\u00a0";
        default:
          return entity;
      }
    },
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function readTag(
  input: string,
  start: number,
): { end: number; closing: boolean; name: string; attributes: string } | null {
  let quote: "'" | '"' | null = null;
  let end = start + 1;
  for (; end < input.length; end += 1) {
    const char = input[end];
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (char === ">") {
      break;
    }
  }
  if (end >= input.length || quote) return null;

  const rawTag = input.slice(start + 1, end);
  const match = /^\s*(\/?)\s*([a-z][a-z0-9:-]*)\b([\s\S]*)$/i.exec(rawTag);
  if (!match) return null;
  return {
    end: end + 1,
    closing: match[1] === "/",
    name: (match[2] ?? "").toLowerCase(),
    attributes: match[3] ?? "",
  };
}

function readHref(attributes: string): string | undefined {
  const attributePattern =
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of attributes.matchAll(attributePattern)) {
    if ((match[1] ?? "").toLowerCase() !== "href") continue;
    const rawValue = match[2] ?? match[3] ?? match[4] ?? "";
    const href = safeArticleHref(decodeHtmlEntities(rawValue));
    return href ?? undefined;
  }
  return undefined;
}

export function parseRichArticleHtml(input: string): RichArticleNode[] {
  const roots: RichArticleNode[] = [];
  const stack: Array<Extract<RichArticleNode, { type: "element" }>> = [];
  let cursor = 0;
  let suppressedTag: string | null = null;

  const appendText = (text: string) => {
    if (!text || suppressedTag) return;
    const value = decodeHtmlEntities(text);
    if (!value) return;
    const parent = stack.at(-1);
    const siblings = parent ? parent.children : roots;
    const previous = siblings.at(-1);
    if (previous?.type === "text") previous.value += value;
    else siblings.push({ type: "text", value });
  };

  while (cursor < input.length) {
    if (suppressedTag) {
      const closingPattern = new RegExp(`<\\/\\s*${suppressedTag}\\s*>`, "i");
      const rest = input.slice(cursor);
      const closing = closingPattern.exec(rest);
      if (!closing) break;
      cursor += (closing.index ?? 0) + closing[0].length;
      suppressedTag = null;
      continue;
    }

    if (input.startsWith("<!--", cursor)) {
      const commentEnd = input.indexOf("-->", cursor + 4);
      cursor = commentEnd < 0 ? input.length : commentEnd + 3;
      continue;
    }

    if (input[cursor] !== "<") {
      const nextTag = input.indexOf("<", cursor);
      const end = nextTag < 0 ? input.length : nextTag;
      appendText(input.slice(cursor, end));
      cursor = end;
      continue;
    }

    const tag = readTag(input, cursor);
    if (!tag) {
      appendText("<");
      cursor += 1;
      continue;
    }
    cursor = tag.end;

    if (DROP_CONTENT_TAGS.has(tag.name)) {
      if (!tag.closing) suppressedTag = tag.name;
      continue;
    }
    const canonicalName = tag.name === "div" ? "p" : tag.name;
    if (!ALLOWED_ARTICLE_TAGS.has(canonicalName as RichArticleTag)) continue;

    const name = canonicalName as RichArticleTag;
    if (tag.closing) {
      const openIndex = stack.map(({ tag: openTag }) => openTag).lastIndexOf(name);
      if (openIndex >= 0) stack.length = openIndex;
      continue;
    }

    const element: Extract<RichArticleNode, { type: "element" }> = {
      type: "element",
      tag: name,
      ...(name === "a" && readHref(tag.attributes)
        ? { href: readHref(tag.attributes) }
        : {}),
      children: [],
    };
    const parent = stack.at(-1);
    (parent ? parent.children : roots).push(element);
    if (name !== "br" && !/\/\s*$/.test(tag.attributes)) {
      stack.push(element);
    }
  }

  return roots;
}

function serializeRichNodes(nodes: RichArticleNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return escapeHtml(node.value);
      const href =
        node.tag === "a" && node.href
          ? ` href="${escapeHtml(node.href)}"`
          : "";
      if (node.tag === "br") return "<br>";
      return `<${node.tag}${href}>${serializeRichNodes(node.children)}</${node.tag}>`;
    })
    .join("");
}

export function looksLikeRichArticleHtml(content: string): boolean {
  return /<\/?[a-z][^>]*>/i.test(content);
}

export function sanitizeArticleHtml(content: string): string {
  return serializeRichNodes(parseRichArticleHtml(content));
}

export function sanitizeArticleContent(content: string): string {
  return looksLikeRichArticleHtml(content)
    ? sanitizeArticleHtml(content)
    : content;
}

function serializeInline(nodes: ArticleInlineNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return escapeHtml(node.value);
      if (node.type === "link") {
        return `<a href="${escapeHtml(node.href)}">${serializeInline(node.label)}</a>`;
      }
      const tag =
        node.type === "bold"
          ? "strong"
          : node.type === "italic"
            ? "em"
            : "u";
      return `<${tag}>${serializeInline(node.children)}</${tag}>`;
    })
    .join("");
}

export function articleContentToHtml(content: string): string {
  if (looksLikeRichArticleHtml(content)) {
    return sanitizeArticleHtml(content);
  }
  return parseArticleContent(content)
    .map((block) => {
      if (block.type === "h2" || block.type === "h3" || block.type === "paragraph") {
        const tag = block.type === "paragraph" ? "p" : block.type;
        return `<${tag}>${serializeInline(block.children)}</${tag}>`;
      }
      const tag = block.type === "unordered-list" ? "ul" : "ol";
      return `<${tag}>${block.items
        .map((item) => `<li>${serializeInline(item)}</li>`)
        .join("")}</${tag}>`;
    })
    .join("");
}

export function parseArticleInline(value: string): ArticleInlineNode[] {
  const tokenPattern =
    /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*/g;
  const nodes: ArticleInlineNode[] = [];
  let cursor = 0;

  for (const match of value.matchAll(tokenPattern)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      nodes.push({ type: "text", value: value.slice(cursor, index) });
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      const href = safeArticleHref(match[2]);
      if (href) {
        nodes.push({
          type: "link",
          label: parseArticleInline(match[1]),
          href,
        });
      } else {
        nodes.push({ type: "text", value: match[0] });
      }
    } else if (match[3] !== undefined) {
      nodes.push({ type: "bold", children: parseArticleInline(match[3]) });
    } else if (match[4] !== undefined) {
      nodes.push({ type: "underline", children: parseArticleInline(match[4]) });
    } else if (match[5] !== undefined) {
      nodes.push({ type: "italic", children: parseArticleInline(match[5]) });
    }
    cursor = index + match[0].length;
  }

  if (cursor < value.length) {
    nodes.push({ type: "text", value: value.slice(cursor) });
  }
  return nodes;
}

export function parseArticleContent(content: string): ArticleBlock[] {
  const blocks: ArticleBlock[] = [];
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({
        type: "paragraph",
        children: parseArticleInline(paragraphLines.join(" ")),
      });
      paragraphLines = [];
    }
  };

  for (let index = 0; index < lines.length; ) {
    const line = lines[index]?.trim() ?? "";
    if (!line) {
      flushParagraph();
      index += 1;
      continue;
    }

    const heading = /^(##|###)\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({
        type: heading[1] === "##" ? "h2" : "h3",
        children: parseArticleInline(heading[2] ?? ""),
      });
      index += 1;
      continue;
    }

    const listType = /^-\s+/.test(line)
      ? "unordered-list"
      : /^\d+\.\s+/.test(line)
        ? "ordered-list"
        : null;
    if (listType) {
      flushParagraph();
      const items: ArticleInlineNode[][] = [];
      while (index < lines.length) {
        const itemLine = lines[index]?.trim() ?? "";
        const itemMatch =
          listType === "unordered-list"
            ? /^-\s+(.+)$/.exec(itemLine)
            : /^\d+\.\s+(.+)$/.exec(itemLine);
        if (!itemMatch) {
          break;
        }
        items.push(parseArticleInline(itemMatch[1] ?? ""));
        index += 1;
      }
      blocks.push({ type: listType, items });
      continue;
    }

    paragraphLines.push(line);
    index += 1;
  }

  flushParagraph();
  return blocks;
}
