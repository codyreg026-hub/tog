"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import type { AdminActionState } from "@/app/admin/actions";
import { writeAuditLog } from "@/lib/audit";
import {
  normalizeBlogSlug,
} from "@/lib/blog-policy";
import { sanitizeArticleContent } from "@/lib/article-formatting";
import { prisma } from "@/lib/prisma";
import { requireAdminCapability, RoleAuthorizationError } from "@/lib/rbac";

class BlogActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BlogActionError";
  }
}

function formString(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function actionError(error: unknown): AdminActionState {
  if (error instanceof BlogActionError || error instanceof RoleAuthorizationError) {
    return { error: error.message, success: null };
  }
  console.error("Knowledge hub action failed.", error);
  return {
    error: "The article could not be saved. Refresh the page and try again.",
    success: null,
  };
}

function blogInput(formData: FormData) {
  return z
    .object({
      blogPostId: z.string().trim().max(191),
      title: z.string().trim().min(3).max(191),
      slug: z.string().trim().max(191),
      category: z.string().trim().min(2).max(191),
      excerpt: z.string().trim().min(5).max(5000),
      content: z.string().trim().min(20).max(50_000),
      coverImageUrl: z
        .string()
        .trim()
        .max(2048)
        .refine((value) => {
          if (!value) {
            return true;
          }
          try {
            return new URL(value).protocol === "https:";
          } catch {
            return false;
          }
        }, "Cover image URL must use HTTPS."),
      coverImageAlt: z.string().trim().max(500),
    })
    .superRefine((data, context) => {
      if (data.coverImageUrl && !data.coverImageAlt) {
        context.addIssue({
          code: "custom",
          message: "Add descriptive alt text for the cover image.",
          path: ["coverImageAlt"],
        });
      }
    })
    .safeParse({
      blogPostId: formString(formData, "blogPostId"),
      title: formString(formData, "title"),
      slug: formString(formData, "slug"),
      category: formString(formData, "category"),
      excerpt: formString(formData, "excerpt"),
      content: sanitizeArticleContent(formString(formData, "content")),
      coverImageUrl: formString(formData, "coverImageUrl"),
      coverImageAlt: formString(formData, "coverImageAlt"),
    });
}

function snapshot(post: {
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  content: string;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  isPublished: boolean;
  publishedAt: Date | null;
  deletedAt: Date | null;
}) {
  return {
    title: post.title,
    slug: post.slug,
    category: post.category,
    excerpt: post.excerpt,
    content: post.content,
    coverImageUrl: post.coverImageUrl,
    coverImageAlt: post.coverImageAlt,
    isPublished: post.isPublished,
    publishedAt: post.publishedAt?.toISOString() ?? null,
    deletedAt: post.deletedAt?.toISOString() ?? null,
  };
}

async function uniqueSlug(
  tx: Prisma.TransactionClient,
  requestedValue: string,
  exceptId?: string,
): Promise<string> {
  const baseSlug = normalizeBlogSlug(requestedValue);
  if (!baseSlug) {
    throw new BlogActionError("Enter a title or a valid URL slug.");
  }

  for (let suffixNumber = 1; suffixNumber <= 10_000; suffixNumber += 1) {
    const suffix = suffixNumber === 1 ? "" : `-${suffixNumber}`;
    const candidateBase = baseSlug.slice(0, 191 - suffix.length).replace(/-+$/g, "");
    const candidate = `${candidateBase}${suffix}`;
    const conflict = await tx.blogPost.findFirst({
      where: {
        slug: candidate,
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (!conflict) {
      return candidate;
    }
  }

  throw new BlogActionError("A unique URL slug could not be generated.");
}

function revalidateBlog(slugs: string[] = []): void {
  revalidatePath("/blog");
  revalidatePath("/blog/[slug]", "page");
  revalidatePath("/admin/blog");
  for (const slug of new Set(slugs.filter(Boolean))) {
    revalidatePath(`/blog/${slug}`);
  }
}

export async function createBlogPostAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("blog");
  const parsed = blogInput(formData);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter valid article details.",
      success: null,
    };
  }

  let createdSlug = "";
  try {
    await prisma.$transaction(async (tx) => {
      createdSlug = await uniqueSlug(
        tx,
        parsed.data.slug || parsed.data.title,
      );
      const post = await tx.blogPost.create({
        data: {
          title: parsed.data.title,
          slug: createdSlug,
          category: parsed.data.category,
          excerpt: parsed.data.excerpt,
          content: parsed.data.content,
          coverImageUrl: parsed.data.coverImageUrl || null,
          coverImageAlt: parsed.data.coverImageAlt || null,
          authorId: actor.id,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "blog_post.created",
        targetEntity: "BlogPost",
        targetId: post.id,
        metadata: { after: snapshot(post) },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateBlog([createdSlug]);
  return { error: null, success: "Draft article created." };
}

export async function updateBlogPostAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("blog");
  const parsed = blogInput(formData);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter valid article details.",
      success: null,
    };
  }
  if (!parsed.data.blogPostId) {
    return { error: "Choose an article to update.", success: null };
  }

  let previousSlug = "";
  let updatedSlug = "";
  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.blogPost.findFirst({
        where: { id: parsed.data.blogPostId, deletedAt: null },
      });
      if (!existing) {
        throw new BlogActionError("Article not found.");
      }

      previousSlug = existing.slug;
      updatedSlug = await uniqueSlug(
        tx,
        parsed.data.slug || existing.slug,
        existing.id,
      );
      const updated = await tx.blogPost.update({
        where: { id: existing.id },
        data: {
          title: parsed.data.title,
          slug: updatedSlug,
          category: parsed.data.category,
          excerpt: parsed.data.excerpt,
          content: parsed.data.content,
          coverImageUrl: parsed.data.coverImageUrl || null,
          coverImageAlt: parsed.data.coverImageAlt || null,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "blog_post.updated",
        targetEntity: "BlogPost",
        targetId: existing.id,
        metadata: {
          before: snapshot(existing),
          after: snapshot(updated),
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateBlog([previousSlug, updatedSlug]);
  return { error: null, success: "Article saved." };
}

export async function toggleBlogPostPublishedAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("blog");
  const blogPostId = z.string().trim().min(1).max(191).safeParse(
    formString(formData, "blogPostId"),
  );
  if (!blogPostId.success) {
    return { error: "Choose an article to update.", success: null };
  }

  let slug = "";
  let isPublished = false;
  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.blogPost.findFirst({
        where: { id: blogPostId.data, deletedAt: null },
      });
      if (!existing) {
        throw new BlogActionError("Article not found.");
      }
      slug = existing.slug;
      isPublished = !existing.isPublished;
      const updated = await tx.blogPost.update({
        where: { id: existing.id },
        data: {
          isPublished,
          publishedAt: isPublished
            ? existing.publishedAt ?? new Date()
            : existing.publishedAt,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: isPublished
          ? "blog_post.published"
          : "blog_post.unpublished",
        targetEntity: "BlogPost",
        targetId: existing.id,
        metadata: {
          before: snapshot(existing),
          after: snapshot(updated),
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateBlog([slug]);
  return {
    error: null,
    success: isPublished ? "Article published." : "Article unpublished.",
  };
}

export async function softDeleteBlogPostAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("blog");
  const blogPostId = z.string().trim().min(1).max(191).safeParse(
    formString(formData, "blogPostId"),
  );
  if (!blogPostId.success) {
    return { error: "Choose an article to remove.", success: null };
  }

  let slug = "";
  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.blogPost.findFirst({
        where: { id: blogPostId.data, deletedAt: null },
      });
      if (!existing) {
        throw new BlogActionError("Article not found.");
      }
      slug = existing.slug;
      const updated = await tx.blogPost.update({
        where: { id: existing.id },
        data: { isPublished: false, deletedAt: new Date() },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "blog_post.soft_deleted",
        targetEntity: "BlogPost",
        targetId: existing.id,
        metadata: {
          before: snapshot(existing),
          after: snapshot(updated),
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateBlog([slug]);
  return { error: null, success: "Article moved to the archive." };
}
