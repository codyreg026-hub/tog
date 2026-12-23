import Link from "next/link";
import {
  ArrowRight,
  BatteryCharging,
  CheckCircle2,
  ShieldCheck,
  Sun,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { formatKes } from "@/lib/format";
import { getSolarKitMetrics } from "@/lib/solar-metrics";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [kits, projects] = await Promise.all([
    prisma.solarKit.findMany({
      where: { deletedAt: null },
      include: {
        items: {
          where: { product: { deletedAt: null } },
          include: { product: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
    prisma.installationCaseStudy.findMany({
      orderBy: { completedAt: "desc" },
      take: 3,
    }),
  ]);

  return (
    <main>
      <section className="relative isolate overflow-hidden bg-slate-950 text-white">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_35%,rgba(56,182,255,0.2),transparent_38%),radial-gradient(ellipse_at_5%_100%,rgba(245,158,11,0.13),transparent_42%)]"
        />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1.15fr_0.85fr] lg:px-8 lg:py-32">
          <div>
            <Badge className="border-brand/30 bg-brand/10 text-brand" variant="outline">
              Solar energy for Kenya
            </Badge>
            <h1 className="mt-6 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
              Solar systems for homes, farms, and businesses.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
              Plan around the appliances you use, your KPLC bill, and the hours
              you need backup. Compare equipment, then arrange a site visit for
              a system sized to your property.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button
                asChild
                className="h-11 bg-brand px-5 text-brand-ink hover:bg-brand-hover"
                size="lg"
              >
                <Link href="/calculator">
                  Use the Solar Calculator <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </Button>
              <Button
                asChild
                className="h-11 border-slate-600 bg-white/5 px-5 text-white hover:bg-white/10"
                size="lg"
                variant="outline"
              >
                <Link href="/shop">Shop Equipment</Link>
              </Button>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm text-slate-300">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4 text-emerald-400" />
                Clear KES pricing
              </span>
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4 text-emerald-400" />
                Final sizing checked on site
              </span>
            </div>
          </div>

          <div className="mx-auto w-full max-w-md">
            <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-6 shadow-2xl backdrop-blur sm:p-8">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-300">Start with the loads you need</p>
                  <p className="mt-2 text-3xl font-bold">Plan your backup</p>
                </div>
                <span className="flex size-12 items-center justify-center rounded-2xl bg-brand text-brand-ink">
                  <Sun className="size-6" />
                </span>
              </div>
              <div className="mt-8 grid gap-3">
                {[
                  {
                    icon: Zap,
                    title: "Use solar in the day",
                    detail: "Use daytime solar to run appliances and charge the battery.",
                  },
                  {
                    icon: BatteryCharging,
                    title: "Store energy for later",
                    detail: "Size storage for the hours you need power after sunset.",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Check the site before installation",
                    detail: "We confirm the roof, wiring, loads, and equipment on a visit.",
                  },
                ].map((item) => (
                  <div
                    className="flex gap-4 rounded-2xl border border-white/10 bg-slate-900/60 p-4"
                    key={item.title}
                  >
                    <item.icon className="mt-0.5 size-5 shrink-0 text-brand" />
                    <div>
                      <p className="font-semibold">{item.title}</p>
                      <p className="mt-1 text-sm text-slate-400">{item.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-xs leading-5 text-slate-400">
                A site visit confirms the final system size and price.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-brand-ink">
              Bundled equipment
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Pre-Built Solar Kits
            </h2>
            <p className="mt-3 max-w-2xl text-slate-600">
              Compare the panels, inverter, battery, and protection equipment in
              each bundle. We can check the fit during a site visit.
            </p>
          </div>
          <Button asChild className="self-start sm:self-auto" variant="outline">
            <Link href="/kits">
              View all kits <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Button>
        </div>
        {kits.length ? (
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {kits.map((kit) => {
              const metrics = getSolarKitMetrics(kit.items);
              return (
                <article
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                  key={kit.id}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                      <Sun className="size-5" />
                    </span>
                    <Badge className="border-brand-border bg-brand-soft text-brand-ink" variant="outline">
                      {metrics.photovoltaicWatts
                        ? `${(metrics.photovoltaicWatts / 1000).toFixed(2)} kW PV`
                        : "Solar system"}
                    </Badge>
                  </div>
                  <h3 className="mt-5 text-xl font-semibold text-slate-900">{kit.name}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">
                    {kit.description}
                  </p>
                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <span className="text-lg font-bold text-slate-900">
                      {formatKes(Number(kit.price))}
                    </span>
                    <Link
                      className="inline-flex items-center gap-1 text-sm font-semibold text-brand-ink hover:underline"
                      href="/kits"
                    >
                      Kit details <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mt-8 rounded-xl border border-slate-200 bg-white p-6 text-slate-600">
            Solar kits are being prepared. Contact us to discuss a system for your
            property.
          </p>
        )}
      </section>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-brand-ink">
              Project experience
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Recent installations
            </h2>
            <p className="mt-4 leading-7 text-slate-600">
              See what was installed and the loads each system was set up to run.
            </p>
            <div className="mt-7 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-2xl font-bold text-slate-900">{projects.length}</p>
                <p className="mt-1 text-xs text-slate-600">Completed installations</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-2xl font-bold text-slate-900">KES</p>
                <p className="mt-1 text-xs text-slate-600">Local currency pricing</p>
              </div>
            </div>
            <div className="mt-5 rounded-xl border border-brand-border bg-brand-soft p-4">
              <div className="flex gap-3">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-ink" />
                <div>
                  <p className="font-semibold text-slate-900">Check warranty terms</p>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    Warranty periods differ by product. Check the product terms
                    before ordering.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {projects.length ? (
              projects.map((project) => (
                <article
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-5"
                  key={project.id}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-ink">
                    {project.location}
                  </p>
                  <h3 className="mt-3 text-lg font-semibold text-slate-900">
                    {project.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {project.description}
                  </p>
                  <p className="mt-4 text-sm font-medium text-slate-800">
                    {Number(project.systemSizeKw).toFixed(2)} kW installed
                  </p>
                </article>
              ))
            ) : (
              <p className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-slate-600 sm:col-span-2">
                Project stories will appear here as installations are completed.
              </p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
