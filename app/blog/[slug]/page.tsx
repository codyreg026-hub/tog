import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ArticleContent } from "@/components/blog/ArticleContent";
import {
  getBlogArticleNextStep,
  isPublicBlogPost,
} from "@/lib/blog-policy";
import { estimateArticleReadingTime } from "@/lib/blog-reading-time";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function formatPublishedDate(date: Date): string {
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await prisma.blogPost.findUnique({
    where: { slug },
    select: {
      title: true,
      category: true,
      excerpt: true,
      content: true,
      coverImageUrl: true,
      coverImageAlt: true,
      publishedAt: true,
      isPublished: true,
      deletedAt: true,
    },
  });

  if (!isPublicBlogPost(post)) {
    notFound();
  }
  const readingTime = estimateArticleReadingTime(post.content);
  const nextStep = getBlogArticleNextStep(post.category);

  return (
    <main>
      <header className="bg-slate-950 text-white">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <Link
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white"
            href="/blog"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Knowledge Hub
          </Link>
          <div className="mt-8 flex items-center gap-2 text-sm font-semibold text-amber-400">
            <BookOpen aria-hidden="true" className="size-4" />
            <span>{post.category}</span>
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">
            {post.title}
          </h1>
          <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-300">
            {post.excerpt}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-400">
            <time dateTime={post.publishedAt.toISOString()}>
              Published {formatPublishedDate(post.publishedAt)}
            </time>
            <span
              aria-label={`Estimated reading time: ${readingTime.label}`}
              className="rounded-full bg-white/10 px-2.5 py-1"
            >
              {readingTime.label}
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:px-8 lg:py-16">
        <article className="min-w-0">
          {post.coverImageUrl ? (
            <img
              alt={post.coverImageAlt || post.title}
              className="mb-8 max-h-[28rem] w-full rounded-2xl object-cover"
              src={post.coverImageUrl}
            />
          ) : null}
          <ArticleContent content={post.content} />
          <p className="mt-10 border-t border-slate-200 pt-5 text-sm leading-6 text-slate-500">
            System sizing depends on the equipment, site conditions and how
            energy is used. Confirm product specifications with the manufacturer
            and arrange a site assessment before making installation decisions.
          </p>
        </article>

        <aside className="h-fit rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
          <h2 className="text-lg font-semibold text-slate-950">
            Planning a system?
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Start with an energy estimate or arrange an engineer visit to review
            your site and equipment needs.
          </p>
          <div className="mt-5 grid gap-2">
            <Button asChild>
              <Link href="/calculator">
                Open solar calculator
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/book-survey">Book a site survey</Link>
            </Button>
          </div>
        </aside>
      </div>

      <section className="mx-auto mb-16 max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">
            Recommended next step · {post.category}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">
            {nextStep.title}
          </h2>
          <p className="mt-3 max-w-2xl leading-7 text-slate-700">
            {nextStep.description}
          </p>
          <Button asChild className="mt-5">
            <Link href={nextStep.href}>
              {nextStep.cta}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
