"use client";

import { useState } from "react";
import { ArticleContentEditor } from "@/components/admin/ArticleContentEditor";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { articleContentToHtml } from "@/lib/article-formatting";

export type BlogPostFieldsData = {
  id?: string;
  title?: string;
  slug?: string;
  category?: string;
  excerpt?: string;
  content?: string;
  coverImageUrl?: string | null;
  coverImageAlt?: string | null;
};

function isRecommendedCtaPresent(content: string): boolean {
  return /href=(["'])(?:\/calculator|\/book-survey)(?:[?#][^"']*)?\1/i.test(
    content,
  );
}

function ChecklistItem({
  complete,
  children,
}: {
  complete: boolean;
  children: string;
}) {
  return (
    <li className={complete ? "text-emerald-800" : "text-amber-800"}>
      <span aria-hidden="true">{complete ? "✓ " : "• "}</span>
      {children}
    </li>
  );
}

export function BlogArticleFields({
  post,
}: {
  post?: BlogPostFieldsData;
}) {
  const [excerpt, setExcerpt] = useState(post?.excerpt ?? "");
  const [coverImageUrl, setCoverImageUrl] = useState(post?.coverImageUrl ?? "");
  const [coverImageAlt, setCoverImageAlt] = useState(post?.coverImageAlt ?? "");
  const [content, setContent] = useState(() =>
    articleContentToHtml(post?.content ?? ""),
  );
  const hasImage = Boolean(coverImageUrl.trim());
  const hasAlt = Boolean(coverImageAlt.trim());
  const isReady = excerpt.trim().length >= 5 && (!hasImage || hasAlt) &&
    isRecommendedCtaPresent(content);

  return (
    <>
      {post?.id ? (
        <input name="blogPostId" type="hidden" value={post.id} />
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Article title
          <Input
            defaultValue={post?.title}
            maxLength={191}
            minLength={3}
            name="title"
            required
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          URL slug
          <Input
            defaultValue={post?.slug}
            maxLength={191}
            name="slug"
            placeholder="Leave blank to create from the title"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Category
          <Input
            defaultValue={post?.category}
            maxLength={191}
            minLength={2}
            name="category"
            placeholder="Battery planning"
            required
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Cover image URL (HTTPS)
          <Input
            maxLength={2048}
            name="coverImageUrl"
            onChange={(event) => setCoverImageUrl(event.target.value)}
            type="url"
            value={coverImageUrl}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
          Cover image alt text
          <Input
            maxLength={500}
            name="coverImageAlt"
            onChange={(event) => setCoverImageAlt(event.target.value)}
            placeholder="Describe the information conveyed by the image"
            required={hasImage}
            value={coverImageAlt}
          />
          <span className="text-xs font-normal text-slate-500">
            Required when a cover image URL is provided. Leave blank for no
            image.
          </span>
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
          Short excerpt
          <textarea
            className="min-h-20 rounded-md border border-input bg-white px-3 py-2 text-sm"
            maxLength={5000}
            minLength={5}
            name="excerpt"
            onChange={(event) => setExcerpt(event.target.value)}
            required
            value={excerpt}
          />
        </label>
        <div className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
          <span>Article content</span>
          <ArticleContentEditor
            defaultValue={post?.content}
            onContentChange={setContent}
          />
        </div>
      </div>
      <SmartPromptBanner
        description="These are non-blocking editorial prompts except that a supplied cover image requires alt text."
        title="Publishing checklist"
        variant={isReady ? "success" : "warning"}
      >
        <ul className="grid gap-1 text-sm">
          <ChecklistItem complete={excerpt.trim().length >= 5}>
            Add a concise excerpt
          </ChecklistItem>
          <ChecklistItem complete={hasImage && hasAlt}>
            Add a cover image and descriptive alt text
          </ChecklistItem>
          <ChecklistItem complete={isRecommendedCtaPresent(content)}>
            Link to /calculator or /book-survey
          </ChecklistItem>
        </ul>
      </SmartPromptBanner>
    </>
  );
}
