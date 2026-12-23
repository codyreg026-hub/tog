import assert from "node:assert/strict";
import test from "node:test";
import {
  articleContentToHtml,
  parseArticleContent,
  parseArticleInline,
  parseRichArticleHtml,
  sanitizeArticleContent,
  sanitizeArticleHtml,
  safeArticleHref,
  type RichArticleNode,
} from "../lib/article-formatting";
import { estimateArticleReadingTime } from "../lib/blog-reading-time";

test("article parser creates headings and inline emphasis nodes", () => {
  const blocks = parseArticleContent(
    "## Solar basics\n\n### Choosing a battery\n\nUse **reliable** *clear* __labeling__.",
  );

  assert.deepEqual(
    blocks.map((block) => block.type),
    ["h2", "h3", "paragraph"],
  );
  const formattedParagraph = blocks[2];
  assert.ok(formattedParagraph && formattedParagraph.type === "paragraph");
  assert.deepEqual(formattedParagraph.children, [
    { type: "text", value: "Use " },
    { type: "bold", children: [{ type: "text", value: "reliable" }] },
    { type: "text", value: " " },
    { type: "italic", children: [{ type: "text", value: "clear" }] },
    { type: "text", value: " " },
    { type: "underline", children: [{ type: "text", value: "labeling" }] },
    { type: "text", value: "." },
  ]);
});

test("article parser groups bulleted and numbered lists", () => {
  const blocks = parseArticleContent(
    "- Panels\n- Inverter\n\n1. Assess the site\n2. Confirm sizing",
  );

  assert.deepEqual(
    blocks.map((block) => block.type),
    ["unordered-list", "ordered-list"],
  );
  assert.deepEqual(blocks[0], {
    type: "unordered-list",
    items: [
      [{ type: "text", value: "Panels" }],
      [{ type: "text", value: "Inverter" }],
    ],
  });
  assert.deepEqual(blocks[1], {
    type: "ordered-list",
    items: [
      [{ type: "text", value: "Assess the site" }],
      [{ type: "text", value: "Confirm sizing" }],
    ],
  });
});

test("article links allow HTTPS and safe internal paths only", () => {
  assert.equal(safeArticleHref("https://example.com/solar"), "https://example.com/solar");
  assert.equal(safeArticleHref("/book-survey"), "/book-survey");
  assert.equal(safeArticleHref("//example.com"), null);
  assert.equal(safeArticleHref("/\\\\example.com"), null);
  assert.equal(safeArticleHref("javascript:alert(1)"), null);

  const inline = parseArticleInline(
    "[external](https://example.com) [internal](/shop) [unsafe](javascript:alert)",
  );
  assert.deepEqual(inline, [
    {
      type: "link",
      label: [{ type: "text", value: "external" }],
      href: "https://example.com/",
    },
    { type: "text", value: " " },
    {
      type: "link",
      label: [{ type: "text", value: "internal" }],
      href: "/shop",
    },
    { type: "text", value: " " },
    { type: "text", value: "[unsafe](javascript:alert)" },
  ]);
});

test("legacy plain-text paragraphs continue to render as separate paragraphs", () => {
  const blocks = parseArticleContent(
    "First existing paragraph.\r\nStill in the first paragraph.\r\n\r\nSecond existing paragraph.",
  );

  assert.deepEqual(blocks, [
    {
      type: "paragraph",
      children: [
        {
          type: "text",
          value: "First existing paragraph. Still in the first paragraph.",
        },
      ],
    },
    {
      type: "paragraph",
      children: [{ type: "text", value: "Second existing paragraph." }],
    },
  ]);
});

test("rich article HTML retains only allowed formatting tags and safe links", () => {
  const sanitized = sanitizeArticleHtml(
    '<h2 onclick="alert(1)" style="color:red">Title <strong>bold</strong></h2>' +
      '<p>Text <em>italic</em> <u>underlined</u> ' +
      '<a href="https://example.com" onclick="run()">safe</a> ' +
      '<a href="/shop">internal</a> ' +
      '<a href="javascript:alert(1)">unsafe</a></p>' +
      "<ul><li>first</li></ul><ol><li>second</li></ol>" +
      "<script>alert('xss')</script><iframe src='https://evil.test'>frame</iframe>",
  );

  assert.equal(
    sanitized,
    '<h2>Title <strong>bold</strong></h2><p>Text <em>italic</em> ' +
      '<u>underlined</u> <a href="https://example.com/">safe</a> ' +
      '<a href="/shop">internal</a> <a>unsafe</a></p>' +
      "<ul><li>first</li></ul><ol><li>second</li></ol>",
  );
  assert.doesNotMatch(sanitized, /script|iframe|onclick|style=|javascript:/i);

  const nodes = parseRichArticleHtml(sanitized);
  const allowedTags = new Set(["h2", "h3", "p", "strong", "em", "u", "ul", "ol", "li", "a", "br"]);
  const visit = (items: RichArticleNode[]) => {
    for (const item of items) {
      if (item.type === "text") continue;
      assert.ok(allowedTags.has(item.tag));
      if (item.tag === "a" && item.href) {
        assert.ok(item.href.startsWith("https://") || item.href.startsWith("/"));
      }
      visit(item.children);
    }
  };
  visit(nodes);
});

test("sanitizer decodes obfuscated schemes before validating links", () => {
  const sanitized = sanitizeArticleContent(
    '<p><a href="jav&#x61;script:alert(1)" onclick="run()">not clickable</a></p>',
  );
  assert.equal(sanitized, "<p><a>not clickable</a></p>");
  assert.doesNotMatch(sanitized, /javascript:|onclick/i);
});

test("browser-generated div paragraphs normalize to the permitted paragraph tag", () => {
  assert.equal(
    sanitizeArticleHtml("<div>First paragraph</div><div>Second paragraph</div>"),
    "<p>First paragraph</p><p>Second paragraph</p>",
  );
});

test("legacy Markdown and plain-text content converts safely for the visual editor", () => {
  const html = articleContentToHtml(
    "## Existing heading\n\nA **bold** sentence and [safe link](https://example.com).",
  );
  assert.equal(
    html,
    '<h2>Existing heading</h2><p>A <strong>bold</strong> sentence and ' +
      '<a href="https://example.com/">safe link</a>.</p>',
  );
  assert.deepEqual(parseArticleContent("One paragraph.\n\nSecond paragraph.").map((block) => block.type), [
    "paragraph",
    "paragraph",
  ]);
});

test("short article reading time stays below one minute", () => {
  const estimate = estimateArticleReadingTime("A short solar draft.");

  assert.equal(estimate.label, "< 1 min read");
  assert.equal(estimate.totalSeconds < 60, true);
});

test("standard article reading time uses the shared rounded estimate", () => {
  const content = Array.from({ length: 420 }, (_, index) => `technical${index}`).join(" ");
  const estimate = estimateArticleReadingTime(content);

  assert.equal(estimate.wordCount, 420);
  assert.equal(estimate.label, "2 min read");
});

test("list and table scan time is included without inflating a short article", () => {
  const content = [
    "## System checklist",
    ...Array.from({ length: 6 }, (_, index) => `- Check ${index + 1}`),
    "<table><tr><th>Item</th><th>Value</th></tr>",
    ...Array.from({ length: 5 }, (_, index) => `<tr><td>Part ${index + 1}</td><td>Rated capacity</td></tr>`),
    "</table>",
  ].join("\n");
  const estimate = estimateArticleReadingTime(content);

  assert.equal(estimate.scanSeconds, 26);
  assert.equal(estimate.label, "< 1 min read");
});
