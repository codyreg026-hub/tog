import assert from "node:assert/strict";
import test from "node:test";
import {
  canManageBlog,
  filterPublicBlogPosts,
  getBlogArticleNextStep,
  normalizeBlogSlug,
} from "../lib/blog-policy";

test("public blog filtering excludes drafts, deleted posts, and missing publish dates", () => {
  const publishedAt = new Date("2026-10-12T09:00:00.000Z");
  const posts = filterPublicBlogPosts([
    {
      id: "published",
      isPublished: true,
      publishedAt,
      deletedAt: null,
    },
    {
      id: "draft",
      isPublished: false,
      publishedAt: null,
      deletedAt: null,
    },
    {
      id: "deleted",
      isPublished: true,
      publishedAt,
      deletedAt: new Date("2026-11-01T00:00:00.000Z"),
    },
    {
      id: "missing-date",
      isPublished: true,
      publishedAt: null,
      deletedAt: null,
    },
  ]);

  assert.deepEqual(posts.map(({ id }) => id), ["published"]);
});

test("knowledge hub access requires Operations Manager or Super Admin", () => {
  assert.equal(canManageBlog("OPERATIONS_MANAGER"), true);
  assert.equal(canManageBlog("SUPER_ADMIN"), true);
  assert.equal(canManageBlog("SALES_AGENT"), false);
  assert.equal(canManageBlog("TECHNICIAN"), false);
  assert.equal(canManageBlog("CUSTOMER"), false);
});

test("blog slugs normalize accents and punctuation", () => {
  assert.equal(
    normalizeBlogSlug("Solar Pumping: Kisumu & Beyond!"),
    "solar-pumping-kisumu-beyond",
  );
});

test("blog next-step prompts match article categories to relevant actions", () => {
  assert.equal(getBlogArticleNextStep("Battery Planning").href, "/calculator");
  assert.equal(getBlogArticleNextStep("Solar Water Pumping").href, "/book-survey");
  assert.equal(getBlogArticleNextStep("Grid Connection").href, "/book-survey");
  assert.equal(getBlogArticleNextStep("Solar Basics").href, "/calculator");
});
