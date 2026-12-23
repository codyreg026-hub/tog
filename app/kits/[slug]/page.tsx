import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BatteryCharging, CheckCircle2, Sun, Zap } from "lucide-react";
import { AddKitToCartButton } from "@/components/cart/AddToCartButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatKes } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getSolarKitMetrics } from "@/lib/solar-metrics";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const kit = await prisma.solarKit.findFirst({
    where: { slug, deletedAt: null },
    select: { name: true, description: true },
  });
  return kit
    ? { title: kit.name, description: kit.description }
    : { title: "Solar kit not found" };
}

export default async function SolarKitDetailsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const kit = await prisma.solarKit.findFirst({
    where: { slug, deletedAt: null },
    include: {
      items: {
        include: {
          product: {
            select: {
              name: true,
              slug: true,
              sku: true,
              category: true,
              price: true,
              stockCount: true,
              specifications: true,
              deletedAt: true,
            },
          },
        },
      },
    },
  });

  if (!kit) {
    notFound();
  }

  const isReadyForDispatch =
    kit.items.length > 0 &&
    kit.items.every(
      (item) =>
        item.product.deletedAt === null &&
        item.product.stockCount >= item.quantity,
    );
  const metrics = getSolarKitMetrics(kit.items);
  const includedItemsSummary = kit.items
    .filter((item) => item.product.deletedAt === null)
    .map((item) => `${item.quantity} × ${item.product.name}`);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <Link
        className="text-sm font-medium text-brand-ink hover:underline"
        href="/kits"
      >
        ← All solar kits
      </Link>
      <Card className="mt-5 border-slate-200 bg-white py-0 shadow-sm">
        <CardHeader className="border-b border-slate-100 bg-slate-50 px-5 py-6 sm:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <CardTitle className="text-2xl text-slate-950 sm:text-3xl">
                {kit.name}
              </CardTitle>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                {kit.description}
              </p>
            </div>
            <Badge
              className={
                isReadyForDispatch
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }
              variant="outline"
            >
              {isReadyForDispatch
                ? "In Stock — Ready for Dispatch"
                : "Limited / Backorder Items"}
            </Badge>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Metric icon={Zap} label="Inverter" value={metrics.inverterKva ? `${metrics.inverterKva.toFixed(1)} kVA` : "Rating unavailable"} />
            <Metric icon={Sun} label="PV array" value={metrics.photovoltaicWatts ? `${(metrics.photovoltaicWatts / 1000).toFixed(2)} kW` : "Not specified"} />
            <Metric icon={BatteryCharging} label="Usable battery" value={metrics.usableBatteryKwh !== null ? `${metrics.usableBatteryKwh.toFixed(2)} kWh` : "Not specified"} />
          </div>
        </CardHeader>
        <CardContent className="space-y-5 px-5 py-6 sm:px-8">
          <section aria-labelledby="kit-components-heading">
            <h2
              className="font-semibold text-slate-950"
              id="kit-components-heading"
            >
              Included equipment and live stock
            </h2>
            {kit.items.length > 0 ? (
              <ul className="mt-3 divide-y divide-slate-100">
                {kit.items.map((item) => {
                  const available = item.product.deletedAt === null;
                  const ready =
                    available && item.product.stockCount >= item.quantity;
                  return (
                    <li
                      className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-4"
                      key={item.productId}
                    >
                      <div className="min-w-0">
                        {available ? (
                          <Link
                            className="font-medium text-slate-900 hover:text-brand-ink hover:underline"
                            href={`/shop/${item.product.slug}`}
                          >
                            {item.product.name}
                          </Link>
                        ) : (
                          <p className="font-medium text-slate-700">
                            Unavailable catalog item
                          </p>
                        )}
                        <p className="mt-1 text-xs text-slate-500">
                          SKU: {item.product.sku} · Quantity: {item.quantity}
                        </p>
                      </div>
                      <span className="text-sm text-slate-600">
                        {available
                          ? `${item.product.stockCount} available`
                          : "Archived"}
                      </span>
                      <Badge
                        className={
                          ready
                            ? "w-fit border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "w-fit border-amber-200 bg-amber-50 text-amber-900"
                        }
                        variant="outline"
                      >
                        {ready ? (
                          <>
                            <CheckCircle2 aria-hidden="true" className="size-3.5" />
                            Ready
                          </>
                        ) : (
                          "Backorder"
                        )}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-600">
                Kit components are being updated.
              </p>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-sm text-slate-600">Bundle price</span>
            <span className="text-xl font-bold text-slate-950">
              {formatKes(Number(kit.price))}
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Button asChild className="bg-brand text-brand-ink hover:bg-brand-hover">
              <Link href="/calculator">
                Customize in Solar Calculator
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/book-survey">Book a site survey</Link>
            </Button>
            <AddKitToCartButton
              className="border-brand-border text-brand-ink hover:bg-brand-soft"
              id={kit.id}
              includedItemsSummary={includedItemsSummary}
              name={kit.name}
              slug={kit.slug}
              unitPriceKes={Number(kit.price)}
            />
          </div>
        </CardContent>
      </Card>
    </main>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Zap;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <Icon aria-hidden="true" className="size-4 text-brand-ink" />
      <p className="mt-2 text-sm font-semibold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
