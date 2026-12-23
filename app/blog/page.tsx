import Link from "next/link";
import { ArrowRight, BookOpen, CircleHelp } from "lucide-react";
import { getSiteSettings } from "@/lib/site-settings";
import { filterPublicBlogPosts } from "@/lib/blog-policy";
import { estimateArticleReadingTime } from "@/lib/blog-reading-time";
import { prisma } from "@/lib/prisma";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";

const faqs = [
  {
    question: "How do I estimate the battery capacity needed overnight?",
    answer:
      "List the appliances that must run, estimate their watts and hours of use, and total the energy in watt-hours. Convert to kWh and divide by the battery’s usable depth of discharge and expected system efficiency. Have the final design checked against the battery and inverter specifications.",
  },
  {
    question: "Can a hybrid system keep every appliance running during an outage?",
    answer:
      "Not automatically. Backup depends on inverter capacity, battery power and energy, wiring, and which circuits are connected to the backup output. A load audit identifies what can be supported at the same time.",
  },
  {
    question: "What details are needed to size a solar water pump?",
    answer:
      "Useful details include the pump or motor model, borehole depth and dynamic water level, required flow and delivery head, daily pumping schedule, pipe layout, and any controller or variable-frequency-drive information.",
  },
  {
    question: "Does excess solar automatically reduce my KPLC bill through net metering?",
    answer:
      "No. Exporting electricity requires the applicable approvals, compatible metering, and compliance with current rules. Eligibility and settlement terms can change, so confirm the current requirements with KPLC and the relevant regulator before designing around exports.",
  },
  {
    question: "How often should a solar system be maintained?",
    answer:
      "Follow the manufacturer’s instructions and the installer’s handover schedule. Keep panels clear of heavy soiling, check for visible cable or mounting damage safely from the ground, and have electrical inspections performed by qualified personnel.",
  },
];

export const dynamic = "force-dynamic";

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[] }>;
}) {
  const query = await searchParams;
  const [settings, categories, matchingPosts] = await Promise.all([
    getSiteSettings(),
    prisma.blogPost.findMany({
      where: {
        isPublished: true,
        deletedAt: null,
        publishedAt: { not: null },
      },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
    prisma.blogPost.findMany({
      where: {
        isPublished: true,
        deletedAt: null,
        publishedAt: { not: null },
      },
      orderBy: { publishedAt: "desc" },
      select: {
        id: true,
        title: true,
        slug: true,
        category: true,
        excerpt: true,
        content: true,
        coverImageUrl: true,
        coverImageAlt: true,
        publishedAt: true,
        isPublished: true,
        deletedAt: true,
      },
    }),
  ]);
  const categoryNames = categories.map(({ category }) => category);
  const requestedCategory =
    typeof query.category === "string" &&
    categoryNames.includes(query.category)
      ? query.category
      : null;
  const posts = filterPublicBlogPosts(matchingPosts).filter(
    (post) => !requestedCategory || post.category === requestedCategory,
  );
  return (
    <main>
      <section className="bg-slate-950 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-amber-400">
            <BookOpen aria-hidden="true" className="size-4" />
            {settings.companyName} knowledge hub
          </p>
          <h1 className="mt-3 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            Practical solar guides for Kenyan homes, farms, and businesses.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-300">
            Learn the basics of batteries, inverters, water pumping, and grid
            connections before planning a system.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">
            Guides
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Start with the questions that matter
          </h2>
        </div>
        <nav aria-label="Filter articles by topic" className="mt-6 flex flex-wrap gap-2">
          <Link
            aria-current={requestedCategory ? undefined : "page"}
            className={`rounded-full border px-4 py-2 text-sm font-medium ${
              requestedCategory
                ? "border-slate-200 bg-white text-slate-700 hover:border-emerald-500"
                : "border-emerald-700 bg-emerald-700 text-white"
            }`}
            href="/blog"
          >
            All topics
          </Link>
          {categoryNames.map((category) => (
            <Link
              aria-current={requestedCategory === category ? "page" : undefined}
              className={`rounded-full border px-4 py-2 text-sm font-medium ${
                requestedCategory === category
                  ? "border-emerald-700 bg-emerald-700 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:border-emerald-500"
              }`}
              href={`/blog?category=${encodeURIComponent(category)}`}
              key={category}
            >
              {category}
            </Link>
          ))}
        </nav>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {posts.map((post) => {
            const readingTime = estimateArticleReadingTime(post.content);
            return (
              <article
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                key={post.id}
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className="font-semibold uppercase tracking-wider text-emerald-700">
                    {post.category}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <time
                    className="font-medium text-slate-500"
                    dateTime={post.publishedAt.toISOString()}
                  >
                    {new Intl.DateTimeFormat("en-KE", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    }).format(post.publishedAt)}
                  </time>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span
                    aria-label={`Estimated reading time: ${readingTime.label}`}
                    className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600"
                  >
                    {readingTime.label}
                  </span>
                </div>
                {post.coverImageUrl ? (
                  <img
                    alt={post.coverImageAlt || post.title}
                    className="mt-4 max-h-56 w-full rounded-xl object-cover"
                    loading="lazy"
                    src={post.coverImageUrl}
                  />
                ) : null}
                <h3 className="mt-4 text-xl font-semibold leading-7 text-slate-900">
                  <Link
                    className="hover:text-emerald-800"
                    href={`/blog/${post.slug}`}
                  >
                    {post.title}
                  </Link>
                </h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {post.excerpt}
                </p>
                <Link
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:underline"
                  href={`/blog/${post.slug}`}
                >
                  Read article{" "}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </article>
            );
          })}
          {posts.length === 0 ? (
            <SmartPromptBanner
              className="md:col-span-2"
              description="Try another topic or explore the calculator to plan your system."
              primaryAction={{ href: "/calculator", label: "Open the solar calculator" }}
              title="No published articles for this topic yet"
            />
          ) : null}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white" id="frequently-asked-questions">
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
          <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-emerald-700">
            <CircleHelp aria-hidden="true" className="size-4" />
            Frequently asked questions
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Solar questions, answered
          </h2>
          <div className="mt-7 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 px-5">
            {faqs.map((faq) => (
              <details className="group py-5" key={faq.question}>
                <summary className="cursor-pointer list-none pr-6 font-semibold text-slate-900 marker:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {faq.question}
                    <span
                      aria-hidden="true"
                      className="text-xl text-emerald-700 transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </span>
                </summary>
                <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
          <p className="mt-5 text-xs leading-5 text-slate-500">
            Solar rules and utility processes can change. Verify current
            requirements with KPLC, the relevant regulator, product
            manufacturers, and qualified installers.
          </p>
          <Link className="mt-6 inline-flex font-semibold text-emerald-700 hover:underline" href="/services">
            Ask about a site-specific system <ArrowRight aria-hidden="true" className="ml-2 size-4" />
          </Link>
        </div>
      </section>
    </main>
  );
}
