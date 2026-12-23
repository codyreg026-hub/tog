import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { TechnicianAssignmentSelect } from "@/components/admin/TechnicianAssignmentSelect";
import {
  assignSurveyTechnicianAction,
  updateSurveyDeskAction,
} from "@/app/admin/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { prisma } from "@/lib/prisma";
import { requirePageCapability } from "@/lib/rbac";

export const dynamic = "force-dynamic";

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-KE", { dateStyle: "medium" }).format(value);
}

export default async function AdminSurveysPage() {
  const actor = await requirePageCapability("surveys");
  const canAssign = actor.capabilities.surveys;
  const [surveys, technicians] = await Promise.all([
    prisma.siteSurveyBooking.findMany({
      include: { assignedTechnician: { select: { name: true, id: true } } },
      orderBy: [{ status: "asc" }, { preferredDate: "asc" }],
      take: 150,
    }),
    canAssign
      ? prisma.user.findMany({
          where: { role: "TECHNICIAN", isActive: true },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Sales & scheduling desk
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Site Surveys</h1>
        <p className="mt-2 text-slate-600">
          Review incoming requests, schedule visits, and dispatch active technicians.
        </p>
      </div>

      {surveys.length ? (
        <div className="grid gap-4">
          {surveys.map((survey) => {
            const canChangeStatus = ["REQUESTED", "ASSIGNED", "SCHEDULED"].includes(survey.status);
            const statusOptions =
              survey.status === "REQUESTED" || survey.status === "ASSIGNED"
                ? ["SCHEDULED", "CANCELLED"]
                : survey.status === "SCHEDULED"
                  ? ["CANCELLED"]
                  : [];
            const canAssignSurvey =
              canAssign &&
              !["COMPLETED", "CANCELLED"].includes(survey.status) &&
              technicians.length > 0;

            return (
              <Card className="border-slate-200 bg-white" key={survey.id}>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle className="text-base">{survey.bookingReference}</CardTitle>
                    <p className="mt-1 text-sm text-slate-700">
                      {survey.customerName} · {survey.customerEmail} · {survey.customerPhone}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {survey.county} · {survey.townOrEstate} · {formatDate(survey.preferredDate)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="border-slate-200 bg-slate-50 text-slate-700" variant="outline">
                      {survey.status.replaceAll("_", " ")}
                    </Badge>
                    {["IN_PROGRESS", "COMPLETED"].includes(survey.status) ? (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={`/admin/quotes?surveyId=${encodeURIComponent(survey.id)}`}
                        >
                          Create quote
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="grid gap-4 border-t border-slate-100 pt-4 lg:grid-cols-[1fr_18rem_18rem]">
                  <div className="text-sm text-slate-600">
                    <p>{survey.propertyAddress}</p>
                    <p className="mt-1">
                      {survey.recommendedInverterKva
                        ? `${Number(survey.recommendedInverterKva)} kVA`
                        : "System sizing pending"}
                      {survey.recommendedSolarKw
                        ? ` · ${Number(survey.recommendedSolarKw)} kW solar`
                        : ""}
                      {survey.recommendedBatteryKwh
                        ? ` · ${Number(survey.recommendedBatteryKwh)} kWh battery`
                        : ""}
                    </p>
                    <p className="mt-1 text-xs">
                      Location: {survey.coordinateSource.replaceAll("_", " ")}
                      {survey.coordinateSource === "GPS_DEVICE" && survey.gpsAccuracyMeters
                        ? ` (±${survey.gpsAccuracyMeters} m)`
                        : ""}
                    </p>
                    {survey.assignedTechnician ? (
                      <p className="mt-1 font-medium text-emerald-800">
                        Assigned: {survey.assignedTechnician.name}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    {canChangeStatus ? (
                      <AdminActionForm action={updateSurveyDeskAction} submitLabel="Save status">
                        <input name="id" type="hidden" value={survey.id} />
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Update status
                          <select
                            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                            defaultValue={statusOptions[0] ?? ""}
                            name="status"
                            required
                          >
                            {statusOptions.map((status) => (
                              <option key={status} value={status}>{status.replaceAll("_", " ")}</option>
                            ))}
                          </select>
                        </label>
                      </AdminActionForm>
                    ) : (
                      <p className="text-sm text-slate-500">No desk status changes available.</p>
                    )}
                  </div>

                  <div>
                    {canAssignSurvey ? (
                      <AdminActionForm
                        action={assignSurveyTechnicianAction}
                        submitLabel="Assign technician"
                      >
                        <input name="id" type="hidden" value={survey.id} />
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Active technician
                          <TechnicianAssignmentSelect
                            assignedTechnicianId={survey.assignedTechnicianId}
                            technicians={technicians}
                          />
                        </label>
                      </AdminActionForm>
                    ) : (
                      <p className="text-xs leading-5 text-slate-500">
                        {canAssign
                          ? "No active technician accounts are available."
                          : "Technician assignment is restricted to Operations Manager and above."}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <SmartPromptBanner
          description="New customer requests will appear here for scheduling and technician assignment."
          title="No site survey requests yet"
        />
      )}
    </div>
  );
}
