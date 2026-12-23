const WORDS_PER_MINUTE = 210;
const HEADING_SCAN_SECONDS = 2;
const LIST_ITEM_SCAN_SECONDS = 1;
const TABLE_ROW_SCAN_SECONDS = 3;

function decodeCommonEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function extractReadableText(content: string): string {
  return decodeCommonEntities(
    content
      .replace(/<(script|style|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^\s{0,3}#{1,6}\s+/gm, " ")
      .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, " ")
      .replace(/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, " ")
      .replace(/<\/?[^>]+>/g, " ")
      .replace(/(?:\*\*|__|\*|_)(?=\S)|(?<=\S)(?:\*\*|__|\*|_)/g, " ")
      .replace(/`{1,3}/g, " "),
  );
}

function countMatches(content: string, pattern: RegExp): number {
  return [...content.matchAll(pattern)].length;
}

export type ArticleReadingTime = {
  wordCount: number;
  scanSeconds: number;
  totalSeconds: number;
  minutes: number;
  label: string;
};

export function estimateArticleReadingTime(content: string): ArticleReadingTime {
  const prose = extractReadableText(content);
  const wordCount = countMatches(
    prose,
    /[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu,
  );
  const headingCount = countMatches(
    content,
    /(?:^\s{0,3}#{1,6}\s+|<h[1-6]\b)/gim,
  );
  const listItemCount = countMatches(
    content,
    /(?:^\s*(?:[-*+]|\d+\.)\s+|<li\b)/gim,
  );
  const tableRowCount = countMatches(
    content,
    /<tr\b|^\s*\|(?=.*\|)\s*$/gim,
  );
  const scanSeconds =
    headingCount * HEADING_SCAN_SECONDS +
    listItemCount * LIST_ITEM_SCAN_SECONDS +
    tableRowCount * TABLE_ROW_SCAN_SECONDS;
  const totalSeconds = (wordCount / WORDS_PER_MINUTE) * 60 + scanSeconds;
  const minutes =
    totalSeconds < 60 ? 0 : Math.max(1, Math.round(totalSeconds / 60));

  return {
    wordCount,
    scanSeconds,
    totalSeconds,
    minutes,
    label: minutes === 0 ? "< 1 min read" : `${minutes} min read`,
  };
}
