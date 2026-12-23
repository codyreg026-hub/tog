import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { formatKes } from "@/lib/format";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

type EquipmentLine = {
  name: string;
  quantity: number | null;
  capacity: string | null;
};

function getEquipment(value: Prisma.JsonValue | null): EquipmentLine[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return [];
    }

    const name = item.name;
    if (typeof name !== "string") {
      return [];
    }

    return [
      {
        name,
        quantity: typeof item.quantity === "number" ? item.quantity : null,
        capacity: typeof item.capacity === "string" ? item.capacity : null,
      },
    ];
  });
}

function getMetric(
  value: Prisma.JsonValue | null,
  key: string,
): Prisma.JsonValue | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  return value[key] ?? null;
}

function metricNumber(
  value: Prisma.JsonValue | null,
  key: string,
): number | null {
  const metric = getMetric(value, key);
  return typeof metric === "number" ? metric : null;
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await prisma.installationCaseStudy.findUnique({
    where: { slug },
  });

  if (!project) {
    notFound();
  }

  const equipment = getEquipment(project.installedEquipment);
  const monthlyGeneration = metricNumber(
    project.performanceMetrics,
    "estimatedMonthlyGenerationKwh",
  );
  const annualCo2Offset = metricNumber(
    project.performanceMetrics,
    "estimatedAnnualCo2ReductionKg",
  );
  const selfConsumption = metricNumber(
    project.performanceMetrics,
    "estimatedSelfConsumptionPercent",
  );
  const estimateBasis = getMetric(project.performanceMetrics, "estimateBasis");

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-emerald-700"
        href="/projects"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        All projects
      </Link>

      <header className="mt-7 border-b border-slate-200 pb-8">
        <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700">
          <MapPin aria-hidden="true" className="size-4" />
          {project.location} · Completed {project.completedAt.getFullYear()}
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          {project.title}
        </h1>
        <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-600">
          {project.description}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <span className="rounded-lg bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">
            {Number(project.systemSizeKw).toFixed(2)} kW PV
          </span>
          {project.systemSizeKva ? (
            <span className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950">
              {Number(project.systemSizeKva).toFixed(2)} kVA inverter
            </span>
          ) : null}
          {project.estimatedMonthlyKplcSavingsKsh ? (
            <span className="rounded-lg bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">
              {formatKes(Number(project.estimatedMonthlyKplcSavingsKsh))}/month estimated savings
            </span>
          ) : null}
        </div>
      </header>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <Card className="border-slate-200 bg-white">
          <CardHeader>
            <CardTitle className="text-xl text-slate-900">The challenge</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-7 text-slate-600">
              {project.problem ?? project.description}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 bg-white">
          <CardHeader>
            <CardTitle className="text-xl text-slate-900">The solution</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-7 text-slate-600">
              {project.solution ?? project.description}
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="mt-10">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Installed equipment
        </h2>
        {equipment.length ? (
          <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {equipment.map((item) => (
              <li
                className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                key={`${item.name}-${item.quantity ?? "item"}`}
              >
                <span className="font-medium text-slate-900">{item.name}</span>
                <span className="text-sm text-slate-600">
                  {item.quantity !== null ? `Qty ${item.quantity}` : ""}
                  {item.capacity ? `${item.quantity !== null ? " · " : ""}${item.capacity}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl border border-slate-200 bg-white p-5 text-slate-600">
            Equipment details are not available for this project.
          </p>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Estimated performance
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">PV array</p>
            <p className="mt-2 text-xl font-bold text-slate-900">
              {Number(project.systemSizeKw).toFixed(2)} kW
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Monthly generation</p>
            <p className="mt-2 text-xl font-bold text-slate-900">
              {monthlyGeneration !== null
                ? `${monthlyGeneration.toLocaleString("en-KE")} kWh`
                : "Not estimated"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Annual CO₂ reduction</p>
            <p className="mt-2 text-xl font-bold text-slate-900">
              {annualCo2Offset !== null
                ? `${annualCo2Offset.toLocaleString("en-KE")} kg`
                : "Not estimated"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">Self-consumption</p>
            <p className="mt-2 text-xl font-bold text-slate-900">
              {selfConsumption !== null ? `${selfConsumption}% est.` : "Not estimated"}
            </p>
          </div>
        </div>
        {typeof estimateBasis === "string" ? (
          <p className="mt-4 text-xs leading-5 text-slate-500">{estimateBasis}</p>
        ) : null}
        <p className="mt-2 text-xs leading-5 text-slate-500">
          Savings and performance figures are estimates, not guarantees or
          measured results. Actual output depends on tariffs, weather, site
          conditions, system operation, and energy use.
        </p>
      </section>

      <div className="mt-10 rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-8">
        <div>
          <h2 className="text-2xl font-bold">Planning a similar system?</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
            Start with a site survey so the design can account for your loads,
            location, and installation requirements.
          </p>
        </div>
        <Button asChild className="mt-5 shrink-0 bg-amber-500 text-slate-950 hover:bg-amber-400 sm:mt-0">
          <Link href={`/book-survey?project=${encodeURIComponent(project.slug)}`}>
            Request a Similar System <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      </div>
    </main>
  );
}
