import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, FileText, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AddProductToCartButton } from "@/components/cart/AddToCartButton";
import { prisma } from "@/lib/prisma";
import { formatKes } from "@/lib/format";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

function getSpecifications(
  value: Prisma.JsonValue | null,
): [string, Prisma.JsonValue][] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return [];
  }

  return Object.entries(value).filter(
    (entry): entry is [string, Prisma.JsonValue] => entry[1] !== undefined,
  );
}

function formatLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (character) => character.toUpperCase());
}

function formatSpecification(value: Prisma.JsonValue): string {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (value === null) {
    return "Not specified";
  }

  return JSON.stringify(value);
}

function getDatasheetUrl(value: string | null): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await prisma.product.findFirst({
    where: { slug, deletedAt: null },
  });

  if (!product) {
    notFound();
  }

  const specifications = getSpecifications(product.specifications);
  const datasheetUrl = getDatasheetUrl(product.datasheetUrl);

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-ink"
        href="/shop"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to shop
      </Link>

      <div className="mt-7 grid gap-10 lg:grid-cols-[1fr_0.9fr]">
        <div className="flex min-h-80 items-center justify-center rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-100 via-white to-brand-soft p-8">
          <Sun aria-hidden="true" className="size-28 text-brand" strokeWidth={1.2} />
        </div>

        <div className="py-2">
          <Badge className="border-brand-border bg-brand-soft text-brand-ink" variant="outline">
            {product.category}
          </Badge>
          <p className="mt-4 text-sm text-slate-500">SKU: {product.sku}</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {product.name}
          </h1>
          <p className="mt-5 leading-7 text-slate-600">{product.description}</p>
          <p className="mt-6 text-3xl font-bold text-slate-900">
            {formatKes(Number(product.price))}
          </p>
          <div className="mt-4">
            {product.stockCount > 0 ? (
              <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800" variant="outline">
                In stock · {product.stockCount} available
              </Badge>
            ) : (
              <Badge className="border-amber-200 bg-amber-50 text-amber-800" variant="outline">
                Currently unavailable
              </Badge>
            )}
          </div>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <AddProductToCartButton
              className="h-11 bg-brand text-brand-ink hover:bg-brand-hover"
              id={product.id}
              maxStock={product.stockCount}
              name={product.name}
              slug={product.slug}
              unitPriceKes={Number(product.price)}
            />
            <Button asChild className="h-11" variant="outline">
              <Link href="/book-survey">
                Ask about installation <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
          </div>
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
            {datasheetUrl ? (
              <a
                className="inline-flex items-center gap-2 text-sm font-semibold text-brand-ink hover:underline"
                href={datasheetUrl}
                rel="noreferrer"
                target="_blank"
              >
                <FileText aria-hidden="true" className="size-4" />
                View manufacturer datasheet
              </a>
            ) : (
              <p className="text-sm text-slate-600">
                Manufacturer datasheet is not yet available for this item.
              </p>
            )}
            <Link
              className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-brand-ink hover:underline"
              href="#technical-specifications"
            >
              <FileText aria-hidden="true" className="size-4" />
              View technical specification sheet
            </Link>
          </div>
        </div>
      </div>

      <section className="mt-14" id="technical-specifications">
        <div className="border-b border-slate-200 pb-4">
          <p className="text-sm font-semibold uppercase tracking-widest text-brand-ink">
            Product information
          </p>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">
            Technical specifications
          </h2>
        </div>
        {specifications.length ? (
          <dl className="mt-5 grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2">
            {specifications.map(([key, value]) => (
              <div className="bg-white px-5 py-4" key={key}>
                <dt className="text-sm text-slate-500">{formatLabel(key)}</dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {formatSpecification(value)}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-5 rounded-xl border border-slate-200 bg-white p-5 text-slate-600">
            Detailed technical specifications are not available yet. Contact our
            team before selecting this product.
          </p>
        )}
      </section>
    </main>
  );
}
