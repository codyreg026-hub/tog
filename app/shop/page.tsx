import Link from "next/link";
import { ArrowRight, Search, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { AddProductToCartButton } from "@/components/cart/AddToCartButton";
import { prisma } from "@/lib/prisma";
import { formatKes } from "@/lib/format";

export const dynamic = "force-dynamic";

type ShopSearchParams = {
  category?: string | string[];
  q?: string | string[];
};

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<ShopSearchParams>;
}) {
  const params = await searchParams;
  const category = firstValue(params.category).trim();
  const query = firstValue(params.q).trim();
  const where = {
    deletedAt: null,
    ...(category ? { category } : {}),
    ...(query
      ? {
          OR: [
            { name: { contains: query } },
            { description: { contains: query } },
            { sku: { contains: query } },
          ],
        }
      : {}),
  };

  const [products, categoryRows] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.product.findMany({
      where: { deletedAt: null },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
  ]);
  const categories = categoryRows.map((row) => row.category);

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand-ink">
          Equipment
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Equipment Shop
        </h1>
        <p className="mt-4 text-lg leading-7 text-slate-600">
          Browse panels, batteries, inverters, and installation parts. Prices
          are shown in Kenyan shillings.
        </p>
      </div>

      <form
        action="/shop"
        className="mt-8 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[1fr_15rem_auto]"
        method="get"
      >
        <label className="relative block">
          <span className="sr-only">Search products</span>
          <Search
            aria-hidden="true"
            className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          />
          <Input
            className="h-11 pl-9"
            defaultValue={query}
            name="q"
            placeholder="Search products or SKU"
            type="search"
          />
        </label>
        <label>
          <span className="sr-only">Filter by category</span>
          <select
            className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            defaultValue={category}
            name="category"
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <Button className="h-11 bg-brand text-brand-ink hover:bg-brand-hover" type="submit">
          Search equipment
        </Button>
      </form>

      <div className="mt-8 flex items-center justify-between gap-4">
        <p className="text-sm text-slate-600">
          {products.length} {products.length === 1 ? "product" : "products"}
          {category ? ` in ${category}` : ""}
          {query ? ` matching “${query}”` : ""}
        </p>
        {category || query ? (
          <Link className="text-sm font-medium text-brand-ink hover:underline" href="/shop">
            Clear filters
          </Link>
        ) : null}
      </div>

      {products.length ? (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product) => (
            <article
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
              key={product.id}
            >
              <div className="flex h-40 items-center justify-center bg-gradient-to-br from-slate-100 via-white to-brand-soft">
                <Sun aria-hidden="true" className="size-12 text-brand" />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge className="border-slate-200 bg-slate-50 text-slate-700" variant="outline">
                    {product.category}
                  </Badge>
                  <span className="text-xs text-slate-500">{product.sku}</span>
                </div>
                <h2 className="mt-4 text-lg font-semibold leading-6 text-slate-900">
                  <Link className="hover:text-brand-ink" href={`/shop/${product.slug}`}>
                    {product.name}
                  </Link>
                </h2>
                <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-slate-600">
                  {product.description}
                </p>
                <div className="mt-5 flex items-end justify-between gap-3 border-t border-slate-100 pt-4">
                  <span className="font-bold text-slate-900">
                    {formatKes(Number(product.price))}
                  </span>
                  <Link
                    aria-label={`View ${product.name}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline"
                    href={`/shop/${product.slug}`}
                  >
                    Details <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
                <AddProductToCartButton
                  className="mt-4 w-full bg-brand text-brand-ink hover:bg-brand-hover"
                  id={product.id}
                  maxStock={product.stockCount}
                  name={product.name}
                  slug={product.slug}
                  unitPriceKes={Number(product.price)}
                />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <SmartPromptBanner
          className="mt-5"
          description="Try a different search or choose another category."
          primaryAction={{ href: "/shop", label: "Show all equipment" }}
          title="No matching products"
        />
      )}
    </main>
  );
}
