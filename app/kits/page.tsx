import Link from "next/link";
import { ArrowRight, BatteryCharging, Sun, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { AddKitToCartButton } from "@/components/cart/AddToCartButton";
import { prisma } from "@/lib/prisma";
import { formatKes } from "@/lib/format";
import { getSolarKitMetrics } from "@/lib/solar-metrics";

export const dynamic = "force-dynamic";

export default async function KitsPage() {
  const kits = await prisma.solarKit.findMany({
    where: { deletedAt: null },
    include: {
      items: {
        where: { product: { deletedAt: null } },
        include: { product: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand-ink">
          Solar packages
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Pre-Built Solar Kits
        </h1>
        <p className="mt-4 text-lg leading-7 text-slate-600">
          Compare the included panels, inverter, battery, and protection gear.
          We confirm the final design and price after checking your site.
        </p>
      </div>

      {kits.length ? (
        <div className="mt-9 grid gap-6 lg:grid-cols-2">
          {kits.map((kit) => {
            const metrics = getSolarKitMetrics(kit.items);
            const estimatedAutonomy = metrics.estimatedAutonomyHours;

            return (
              <Card
                className="overflow-hidden border-slate-200 bg-white py-0 shadow-sm"
                id={kit.slug}
                key={kit.id}
              >
                <CardHeader className="border-b border-slate-100 bg-slate-50 px-6 py-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-xl">
                      <CardTitle className="text-xl">{kit.name}</CardTitle>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {kit.description}
                      </p>
                    </div>
                    <Badge className="border-brand-border bg-brand-soft text-brand-ink" variant="outline">
                      {formatKes(Number(kit.price))}
                    </Badge>
                  </div>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <Sun className="size-4 text-brand-ink" />
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {metrics.photovoltaicWatts
                          ? `${(metrics.photovoltaicWatts / 1000).toFixed(2)} kW`
                          : "Not specified"}
                      </p>
                      <p className="text-xs text-slate-500">PV array</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <Zap className="size-4 text-brand-ink" />
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {metrics.inverterKva
                          ? `${metrics.inverterKva.toFixed(1)} kVA`
                          : "Rating unavailable"}
                      </p>
                      <p className="text-xs text-slate-500">Inverter capacity</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <BatteryCharging className="size-4 text-slate-700" />
                      <p className="mt-2 text-sm font-semibold text-slate-900">
                        {estimatedAutonomy !== null
                          ? `~${estimatedAutonomy.toFixed(1)} hrs`
                          : "Not estimated"}
                      </p>
                      <p className="text-xs text-slate-500">At an assumed 500W load</p>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="px-6 py-6">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-semibold text-slate-900">Included equipment</h2>
                    <span className="text-xs text-slate-500">Indicative item values</span>
                  </div>
                  {kit.items.length ? (
                    <ul className="mt-4 divide-y divide-slate-100">
                      {kit.items.map((item) => (
                        <li
                          className="flex items-center justify-between gap-4 py-3"
                          key={`${kit.id}-${item.productId}`}
                        >
                          <div>
                            <Link
                              className="text-sm font-medium text-slate-800 hover:text-brand-ink"
                              href={`/shop/${item.product.slug}`}
                            >
                              {item.product.name}
                            </Link>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Quantity: {item.quantity}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-medium text-slate-700">
                            {formatKes(Number(item.product.price.mul(item.quantity)))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-slate-600">
                      Kit equipment details are being updated.
                    </p>
                  )}
                  <p className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-950">
                    Backup hours are estimates at a constant 500W load. Actual
                    time depends on the appliances and battery condition; we
                    confirm the system on site.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <span className="text-sm text-slate-600">Bundle price</span>
                    <span className="text-lg font-bold text-slate-900">
                      {formatKes(Number(kit.price))}
                    </span>
                  </div>
                  <Button asChild className="mt-4 w-full bg-brand text-brand-ink hover:bg-brand-hover">
                    <Link href="/book-survey">
                      Request a site survey <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </Button>
                  <Button asChild className="mt-2 w-full" variant="outline">
                    <Link href={`/kits/${kit.slug}`}>View kit details</Link>
                  </Button>
                  <AddKitToCartButton
                    className="mt-2 w-full border-brand-border text-brand-ink hover:bg-brand-soft"
                    id={kit.id}
                    includedItemsSummary={kit.items.map(
                      (item) => `${item.quantity} × ${item.product.name}`,
                    )}
                    name={kit.name}
                    slug={kit.slug}
                    unitPriceKes={Number(kit.price)}
                  />
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <SmartPromptBanner
          className="mt-8"
          description="Browse individual products or book a site assessment for a system recommendation."
          primaryAction={{ href: "/shop", label: "Browse equipment" }}
          secondaryAction={{ href: "/book-survey", label: "Book a site survey" }}
          title="No solar kits are currently available"
        />
      )}
    </main>
  );
}
