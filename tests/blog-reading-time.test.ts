import assert from "node:assert/strict";
import test from "node:test";
import { estimateArticleReadingTime } from "../lib/blog-reading-time";

test("very short drafts display less than one minute without rounding up", () => {
  const estimate = estimateArticleReadingTime("A short solar draft.");

  assert.equal(estimate.wordCount, 4);
  assert.equal(estimate.minutes, 0);
  assert.equal(estimate.label, "< 1 min read");
});

test("medium prose is estimated at approximately 210 words per minute", () => {
  const mediumArticle = Array.from({ length: 420 }, (_, index) => `technical${index}`).join(" ");
  const estimate = estimateArticleReadingTime(mediumArticle);

  assert.equal(estimate.wordCount, 420);
  assert.equal(estimate.minutes, 2);
  assert.equal(estimate.label, "2 min read");
});

test("lists, headings, and table rows add modest scan time", () => {
  const content = [
    "## System checklist",
    ...Array.from({ length: 6 }, (_, index) => `- Check ${index + 1}`),
    "<table><tr><th>Item</th><th>Value</th></tr>",
    ...Array.from({ length: 5 }, (_, index) => `<tr><td>Part ${index + 1}</td><td>Rated capacity</td></tr>`),
    "</table>",
  ].join("\n");
  const estimate = estimateArticleReadingTime(content);

  assert.equal(estimate.wordCount, 36);
  assert.equal(estimate.scanSeconds, 26);
  assert.equal(estimate.label, "< 1 min read");
});

test("HTML and Markdown formatting is excluded from prose word counts", () => {
  const prose =
    "Solar systems need careful sizing for Kenyan homes and businesses.";
  const formattedMarkdown =
    `## **Solar systems**\n\n${prose} [Read more](/calculator)`;
  const formattedHtml =
    `<h2><strong>Solar systems</strong></h2><p>${prose} ` +
    `<a href="/calculator">Read more</a></p>`;

  const markdownEstimate = estimateArticleReadingTime(formattedMarkdown);
  const htmlEstimate = estimateArticleReadingTime(formattedHtml);

  assert.equal(markdownEstimate.wordCount, 14);
  assert.equal(htmlEstimate.wordCount, 14);
  assert.equal(markdownEstimate.label, "< 1 min read");
  assert.equal(htmlEstimate.label, "< 1 min read");
});
