import { hasMinRole, type UserRole } from "@/lib/roles";

type BlogVisibility = {
  isPublished: boolean;
  publishedAt: Date | null;
  deletedAt: Date | null;
};

export function isPublicBlogPost<T extends BlogVisibility>(
  post: T | null | undefined,
): post is T & {
  isPublished: true;
  publishedAt: Date;
  deletedAt: null;
} {
  return Boolean(
    post &&
      post.isPublished &&
      post.deletedAt === null &&
      post.publishedAt instanceof Date,
  );
}

export function filterPublicBlogPosts<T extends BlogVisibility>(
  posts: readonly T[],
): Array<T & { isPublished: true; publishedAt: Date; deletedAt: null }> {
  return posts.filter(
    (post): post is T & {
      isPublished: true;
      publishedAt: Date;
      deletedAt: null;
    } => isPublicBlogPost(post),
  );
}

export function canManageBlog(role: UserRole): boolean {
  return hasMinRole(role, "OPERATIONS_MANAGER");
}

export function normalizeBlogSlug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getBlogArticleNextStep(category: string): {
  title: string;
  description: string;
  href: "/calculator" | "/book-survey";
  cta: string;
} {
  const normalizedCategory = category.toLowerCase();
  if (/\b(?:water|pump|irrigation)\b/.test(normalizedCategory)) {
    return {
      title: "Plan a solar water-pumping system",
      description:
        "A site assessment can check the pump, water source, head, flow needs, and installation conditions before equipment is selected.",
      href: "/book-survey",
      cta: "Book a site survey",
    };
  }
  if (/\b(?:battery|backup|storage|inverter)\b/.test(normalizedCategory)) {
    return {
      title: "Estimate backup power for your essential loads",
      description:
        "Use an appliance and energy estimate to explore an initial system size, then confirm the design against your site and equipment.",
      href: "/calculator",
      cta: "Open the solar calculator",
    };
  }
  if (/\b(?:grid|net metering|grid-tie)\b/.test(normalizedCategory)) {
    return {
      title: "Check your site and grid requirements",
      description:
        "Talk through the property's electrical setup, usage profile, and applicable utility requirements with the project team.",
      href: "/book-survey",
      cta: "Arrange a site assessment",
    };
  }
  return {
    title: "Take the next step with a system estimate",
    description:
      "Start with your energy needs, then arrange a site assessment before making equipment or installation decisions.",
    href: "/calculator",
    cta: "Open the solar calculator",
  };
}
