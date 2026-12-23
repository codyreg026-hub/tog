import { Plus } from "lucide-react";
import {
  createBlogPostAction,
  softDeleteBlogPostAction,
  toggleBlogPostPublishedAction,
  updateBlogPostAction,
} from "@/app/admin/blog/actions";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import {
  BlogArticleFields,
  type BlogPostFieldsData,
} from "@/components/admin/BlogArticleFields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { estimateArticleReadingTime } from "@/lib/blog-reading-time";
import { prisma } from "@/lib/prisma";
import { requirePageCapability } from "@/lib/rbac";

export const dynamic = "force-dynamic";

function formatDate(date: Date | null): string {
  if (!date) {
    return "Not published";
  }
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export default async function AdminBlogPage() {
  await requirePageCapability("blog");
  const posts = await prisma.blogPost.findMany({
    where: { deletedAt: null },
    orderBy: [{ updatedAt: "desc" }],
  });

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Knowledge Hub
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Blog articles
        </h1>
        <p className="mt-2 max-w-3xl text-slate-600">
          Write and format practical solar guidance visually, then publish it
          for customers.
        </p>
      </div>

      <Card className="mb-7 border-emerald-100 bg-white" id="create-article">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Plus aria-hidden="true" className="size-5 text-emerald-700" />
            Create an article
          </CardTitle>
        </CardHeader>
        <CardContent>
          <AdminActionForm
            action={createBlogPostAction}
            className="gap-4"
            submitLabel="Create draft"
          >
            <BlogArticleFields />
          </AdminActionForm>
        </CardContent>
      </Card>

      <section aria-label="Existing blog articles" className="grid gap-4">
        {posts.map((post) => (
          <details
            className="group rounded-2xl border border-slate-200 bg-white p-5"
            key={post.id}
          >
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-slate-950">
                  {post.title}
                </span>
                <span className="mt-1 block text-sm text-slate-500">
                  {post.category} · {post.isPublished ? "Published" : "Draft"} ·{" "}
                  {formatDate(post.publishedAt)}
                </span>
                <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  {estimateArticleReadingTime(post.content).label}
                </span>
              </span>
              <Button
                className="pointer-events-none"
                size="sm"
                type="button"
                variant="outline"
              >
                Edit article
              </Button>
            </summary>
            <div className="mt-5 border-t border-slate-100 pt-5">
              <AdminActionForm
                action={updateBlogPostAction}
                className="gap-4"
                submitLabel="Save article"
              >
                <BlogArticleFields post={post} />
              </AdminActionForm>
              <div className="mt-4 flex flex-wrap items-start gap-3 border-t border-slate-100 pt-4">
                <AdminActionForm
                  action={toggleBlogPostPublishedAction}
                  className="flex items-center gap-2"
                  submitLabel={post.isPublished ? "Unpublish" : "Publish"}
                >
                  <input name="blogPostId" type="hidden" value={post.id} />
                </AdminActionForm>
                <AdminActionForm
                  action={softDeleteBlogPostAction}
                  className="flex items-center gap-2"
                  submitClassName="border border-red-200 text-red-700 hover:bg-red-50"
                  submitLabel="Move to archive"
                >
                  <input name="blogPostId" type="hidden" value={post.id} />
                </AdminActionForm>
              </div>
            </div>
          </details>
        ))}
        {posts.length === 0 ? (
          <SmartPromptBanner
            description="Create a draft above, then use the editorial checklist and preview before publishing."
            primaryAction={{ href: "#create-article", label: "Create a first draft" }}
            title="The Knowledge Hub is ready for its first article"
          />
        ) : null}
      </section>
    </div>
  );
}
