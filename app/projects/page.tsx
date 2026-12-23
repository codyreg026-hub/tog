import Link from "next/link";
import { ArrowRight, MapPin, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { formatKes } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const projects = await prisma.installationCaseStudy.findMany({
    orderBy: { completedAt: "desc" },
  });

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">
          Installation portfolio
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Solar projects across Kenya
        </h1>
        <p className="mt-4 text-lg leading-7 text-slate-600">
          Explore project goals, system capacity, installed equipment, and
          indicative energy outcomes from residential, institutional, and
          commercial installations.
        </p>
      </div>

      {projects.length ? (
        <div className="mt-9 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <article
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              key={project.id}
            >
              <div className="flex items-center justify-between gap-3">
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800" variant="outline">
                  Completed {project.completedAt.getFullYear()}
                </Badge>
                <Zap aria-hidden="true" className="size-5 text-amber-600" />
              </div>
              <h2 className="mt-5 text-xl font-semibold leading-7 text-slate-900">
                {project.title}
              </h2>
              <p className="mt-3 flex-1 text-sm leading-6 text-slate-600">
                {project.description}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">PV capacity</p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {Number(project.systemSizeKw).toFixed(2)} kW
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Inverter capacity</p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {project.systemSizeKva
                      ? `${Number(project.systemSizeKva).toFixed(2)} kVA`
                      : "Not listed"}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-start justify-between gap-3 text-sm">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <MapPin aria-hidden="true" className="size-4 shrink-0 text-emerald-700" />
                  {project.location}
                </span>
                <span className="text-right font-medium text-slate-800">
                  {project.estimatedMonthlyKplcSavingsKsh
                    ? `${formatKes(Number(project.estimatedMonthlyKplcSavingsKsh))}/mo est.`
                    : "Savings estimate unavailable"}
                </span>
              </div>
              <Button asChild className="mt-6 w-full" variant="outline">
                <Link href={`/projects/${project.slug}`}>
                  Read case study <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </Button>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="text-lg font-semibold text-slate-900">Projects coming soon</h2>
          <p className="mt-2 text-slate-600">
            Completed installation stories will be published here.
          </p>
        </div>
      )}
      <p className="mt-6 text-xs leading-5 text-slate-500">
        Savings and generation figures are estimates, not measured guarantees.
        Actual results depend on tariffs, weather, site conditions, system
        operation, and energy use.
      </p>
    </main>
  );
}
