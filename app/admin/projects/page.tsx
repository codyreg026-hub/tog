import { Plus } from "lucide-react";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { saveCaseStudyAction } from "@/app/admin/projects/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { prisma } from "@/lib/prisma";
import { requirePageCapability } from "@/lib/rbac";

export const dynamic = "force-dynamic";

function CaseStudyFields({
  caseStudy,
}: {
  caseStudy?: {
    id: string;
    title: string;
    slug: string;
    location: string;
    clientType: string | null;
    description: string;
    problem: string | null;
    solution: string | null;
    systemSizeKw: { toString(): string };
    systemSizeKva: { toString(): string } | null;
    batteryCapacityKwh: { toString(): string } | null;
    estimatedMonthlyKplcSavingsKsh: { toString(): string } | null;
    installedEquipment: unknown;
    performanceMetrics: unknown;
    completedAt: Date;
  };
}) {
  return (
    <>
      {caseStudy ? <input name="caseStudyId" type="hidden" value={caseStudy.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Project title
          <Input defaultValue={caseStudy?.title} maxLength={191} minLength={2} name="title" required />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Slug
          <Input defaultValue={caseStudy?.slug} maxLength={191} name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          County / location
          <Input defaultValue={caseStudy?.location} maxLength={191} name="location" required />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Client type
          <Input defaultValue={caseStudy?.clientType ?? ""} maxLength={191} name="clientType" placeholder="Residential, clinic, farm..." />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Solar array (kW)
          <Input defaultValue={caseStudy?.systemSizeKw.toString()} inputMode="decimal" name="solarArrayKw" required />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Inverter capacity (kVA)
          <Input defaultValue={caseStudy?.systemSizeKva?.toString() ?? ""} inputMode="decimal" name="systemSizeKva" />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Battery capacity (kWh)
          <Input defaultValue={caseStudy?.batteryCapacityKwh?.toString() ?? ""} inputMode="decimal" name="batteryCapacityKwh" />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Estimated monthly KPLC savings (KES)
          <Input defaultValue={caseStudy?.estimatedMonthlyKplcSavingsKsh?.toString() ?? ""} inputMode="decimal" name="estimatedMonthlyKplcSavingsKsh" />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Completion date
          <Input defaultValue={caseStudy?.completedAt.toISOString().slice(0, 10)} name="completedAt" required type="date" />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-3">
          Project summary
          <textarea className="min-h-20 rounded-md border border-input bg-white px-3 py-2 text-sm" defaultValue={caseStudy?.description} maxLength={20000} minLength={5} name="summary" required />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Site challenge
          <textarea className="min-h-24 rounded-md border border-input bg-white px-3 py-2 text-sm" defaultValue={caseStudy?.problem ?? ""} maxLength={20000} name="problem" />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Engineering solution
          <textarea className="min-h-24 rounded-md border border-input bg-white px-3 py-2 text-sm" defaultValue={caseStudy?.solution ?? ""} maxLength={20000} name="solution" />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Installed equipment (JSON)
          <textarea className="min-h-24 rounded-md border border-input bg-white px-3 py-2 font-mono text-xs" defaultValue={JSON.stringify(caseStudy?.installedEquipment ?? [], null, 2)} maxLength={20000} name="installedEquipment" />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-3">
          Performance metrics (JSON)
          <textarea className="min-h-24 rounded-md border border-input bg-white px-3 py-2 font-mono text-xs" defaultValue={JSON.stringify(caseStudy?.performanceMetrics ?? {}, null, 2)} maxLength={20000} name="performanceMetrics" />
        </label>
      </div>
    </>
  );
}

export default async function AdminProjectsPage() {
  await requirePageCapability("projects");
  const caseStudies = await prisma.installationCaseStudy.findMany({
    orderBy: { completedAt: "desc" },
  });

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Portfolio management
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Installation Case Studies
        </h1>
        <p className="mt-2 text-slate-600">
          Publish completed Kenyan solar installations with system sizing, equipment, and performance context.
        </p>
      </div>

      <Card className="mb-7 border-emerald-100 bg-white">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Plus aria-hidden="true" className="size-5 text-emerald-700" />
            Create a case study
          </CardTitle>
        </CardHeader>
        <CardContent>
          <AdminActionForm action={saveCaseStudyAction} className="gap-4" submitLabel="Create case study">
            <CaseStudyFields />
          </AdminActionForm>
        </CardContent>
      </Card>

      <div className="grid gap-4">
        {caseStudies.map((caseStudy) => (
          <details className="group rounded-2xl border border-slate-200 bg-white p-5" key={caseStudy.id}>
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
              <span>
                <span className="block font-semibold text-slate-950">{caseStudy.title}</span>
                <span className="mt-1 block text-sm text-slate-500">
                  {caseStudy.location} · {caseStudy.clientType ?? "Client type not set"} · {Number(caseStudy.systemSizeKw)} kW
                  {caseStudy.systemSizeKva ? ` · ${Number(caseStudy.systemSizeKva)} kVA` : ""}
                </span>
              </span>
              <Button className="pointer-events-none" size="sm" type="button" variant="outline">
                Edit details
              </Button>
            </summary>
            <div className="mt-5 border-t border-slate-100 pt-5">
              <AdminActionForm action={saveCaseStudyAction} className="gap-4" submitLabel="Save case study">
                <CaseStudyFields
                  caseStudy={{
                    ...caseStudy,
                    installedEquipment: caseStudy.installedEquipment,
                    performanceMetrics: caseStudy.performanceMetrics,
                  }}
                />
              </AdminActionForm>
            </div>
          </details>
        ))}
        {caseStudies.length === 0 ? (
          <SmartPromptBanner
            description="Published project stories will appear on the public Projects page."
            title="No completed installation case studies yet"
          />
        ) : null}
      </div>
    </div>
  );
}
