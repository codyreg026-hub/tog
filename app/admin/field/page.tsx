import Link from "next/link";
import Image from "next/image";
import { z } from "zod";
import { ExternalLink, MapPin, NotebookPen } from "lucide-react";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { FieldPhotoUpload } from "@/components/admin/FieldPhotoUpload";
import { updateSurveyFieldAction } from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { prisma } from "@/lib/prisma";
import { requirePageCapability } from "@/lib/rbac";

export const dynamic = "force-dynamic";

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-KE", { dateStyle: "medium" }).format(value);
}

function getInspectionPhotoUrls(value: string | null): string[] {
  if (!value) {
    return [];
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(value);
  } catch (error: unknown) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    throw new Error("A survey has an invalid inspection photo list.");
  }
  const parsed = z
    .array(
      z
        .string()
        .url()
        .refine((url) => {
          try {
            const parsedUrl = new URL(url);
            return (
              parsedUrl.protocol === "https:" &&
              parsedUrl.hostname.endsWith(".cloudinary.com")
            );
          } catch {
            return false;
          }
        }),
    )
    .max(10)
    .safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error("A survey has an invalid inspection photo list.");
  }
  return parsed.data;
}

export default async function FieldDispatchPage() {
  const actor = await requirePageCapability("dispatch");
  const isTechnician = actor.role === "TECHNICIAN";
  const canManageDispatchDesk = actor.capabilities.surveys;
  const surveys = await prisma.siteSurveyBooking.findMany({
    where: canManageDispatchDesk
      ? { status: { in: ["REQUESTED", "SCHEDULED", "ASSIGNED", "IN_PROGRESS"] } }
      : { assignedTechnicianId: actor.id },
    include: { assignedTechnician: { select: { name: true } } },
    orderBy: [{ preferredDate: "asc" }, { createdAt: "desc" }],
    take: 100,
  });

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Dispatch operations
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Field Dispatch
        </h1>
        <p className="mt-2 text-slate-600">
          {!canManageDispatchDesk
            ? "Only site surveys assigned to your account are shown."
            : "Active surveys across the dispatch queue."}
        </p>
      </div>

      {surveys.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {surveys.map((survey) => {
            const hasPin =
              survey.coordinateSource !== "UNVERIFIED" &&
              survey.latitude !== null &&
              survey.longitude !== null;
            const latitude = hasPin ? Number(survey.latitude) : null;
            const longitude = hasPin ? Number(survey.longitude) : null;
            const mapsUrl =
              latitude !== null && longitude !== null
                ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`
                : null;
            const canUpdate =
              isTechnician &&
              !["COMPLETED", "CANCELLED"].includes(survey.status) &&
              survey.assignedTechnicianId === actor.id;
            const inspectionPhotoUrls = getInspectionPhotoUrls(
              survey.inspectionPhotoUrls,
            );

            return (
              <Card className="border-slate-200 bg-white" key={survey.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-lg">{survey.bookingReference}</CardTitle>
                      <p className="mt-1 text-sm text-slate-600">
                        {survey.customerName} · {survey.customerPhone}
                      </p>
                    </div>
                    <Badge className="border-slate-200 bg-slate-50 text-slate-700" variant="outline">
                      {survey.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="grid gap-1 text-sm text-slate-700">
                    <p className="font-semibold">{survey.county} · {survey.townOrEstate}</p>
                    <p>{survey.propertyAddress}</p>
                    <p>Preferred date: {formatDate(survey.preferredDate)}</p>
                    {survey.assignedTechnician ? (
                      <p className="text-slate-500">
                        Assigned to {survey.assignedTechnician.name}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      className={
                        survey.coordinateSource === "GPS_DEVICE"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : survey.coordinateSource === "MAP_PIN_SELECTED"
                            ? "border-sky-200 bg-sky-50 text-sky-800"
                            : "border-slate-200 bg-slate-100 text-slate-600"
                      }
                      variant="outline"
                    >
                      <MapPin aria-hidden="true" />
                      {survey.coordinateSource === "GPS_DEVICE"
                        ? `GPS device${survey.gpsAccuracyMeters ? ` · ±${survey.gpsAccuracyMeters} m` : ""}`
                        : survey.coordinateSource === "MAP_PIN_SELECTED"
                          ? "Map pin selected"
                          : "Location unverified"}
                    </Badge>
                    {mapsUrl ? (
                      <a
                        className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline"
                        href={mapsUrl}
                        rel="noreferrer"
                        target="_blank"
                      >
                        Open in Google Maps <ExternalLink aria-hidden="true" className="size-3.5" />
                      </a>
                    ) : null}
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                    <p className="font-semibold text-slate-800">
                      {survey.recommendedInverterKva
                        ? `${Number(survey.recommendedInverterKva)} kVA inverter`
                        : "System size to be assessed"}
                      {survey.recommendedSolarKw
                        ? ` · ${Number(survey.recommendedSolarKw)} kW array`
                        : ""}
                      {survey.recommendedBatteryKwh
                        ? ` · ${Number(survey.recommendedBatteryKwh)} kWh battery`
                        : ""}
                    </p>
                    {survey.notes ? <p className="mt-1">Customer notes: {survey.notes}</p> : null}
                    {survey.technicianNotes ? (
                      <p className="mt-1">Field notes: {survey.technicianNotes}</p>
                    ) : null}
                    {survey.customerCompletionSummary ? (
                      <p className="mt-1">
                        Customer completion summary:{" "}
                        {survey.customerCompletionSummary}
                      </p>
                    ) : null}
                    {survey.warrantyStatus ? (
                      <p className="mt-1">
                        Warranty status:{" "}
                        {survey.warrantyStatus.replaceAll("_", " ").toLowerCase()}
                      </p>
                    ) : null}
                  </div>
                  {canUpdate ? (
                    <>
                      <AdminActionForm
                        action={updateSurveyFieldAction}
                        className="grid gap-3 rounded-xl border border-slate-200 p-3"
                        submitLabel="Save field update"
                      >
                        <input name="id" type="hidden" value={survey.id} />
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Work status
                          <select
                            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
                            defaultValue={
                              survey.status === "IN_PROGRESS"
                                ? "COMPLETED"
                                : "IN_PROGRESS"
                            }
                            name="status"
                          >
                            {survey.status !== "IN_PROGRESS" ? (
                              <option value="IN_PROGRESS">Mark in progress</option>
                            ) : null}
                            {survey.status === "IN_PROGRESS" ? (
                              <option value="COMPLETED">Mark completed</option>
                            ) : null}
                          </select>
                        </label>
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          <span className="flex items-center gap-1">
                            <NotebookPen aria-hidden="true" className="size-3.5" />
                            Technician field notes
                          </span>
                          <textarea
                            className="min-h-20 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
                            defaultValue={survey.technicianNotes ?? ""}
                            maxLength={5000}
                            name="technicianNotes"
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Customer completion summary
                          <textarea
                            className="min-h-20 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
                            defaultValue={survey.customerCompletionSummary ?? ""}
                            maxLength={3000}
                            name="customerCompletionSummary"
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Warranty status
                          <select
                            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800"
                            defaultValue={survey.warrantyStatus ?? ""}
                            name="warrantyStatus"
                          >
                            <option value="">Select when completing</option>
                            <option value="PENDING_CONFIRMATION">
                              Pending confirmation
                            </option>
                            <option value="WARRANTY_REGISTERED">
                              Warranty registered
                            </option>
                            <option value="NO_WARRANTY">No warranty</option>
                            <option value="NOT_APPLICABLE">Not applicable</option>
                          </select>
                        </label>
                      </AdminActionForm>
                      <FieldPhotoUpload
                        initialPhotoUrls={inspectionPhotoUrls}
                        surveyId={survey.id}
                      />
                    </>
                  ) : null}
                  {!canUpdate && inspectionPhotoUrls.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {inspectionPhotoUrls.map((url) => (
                          <a
                            className="overflow-hidden rounded-md border border-slate-200"
                            href={url}
                            key={url}
                            rel="noreferrer"
                            target="_blank"
                          >
                            <Image
                              alt="Site inspection"
                              className="h-28 w-full object-cover"
                              height={224}
                              src={url}
                              unoptimized
                              width={336}
                            />
                          </a>
                        ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <SmartPromptBanner
          description={!canManageDispatchDesk
            ? "Assigned site visits will appear here."
            : "New and scheduled surveys will appear here."}
          primaryAction={
            actor.capabilities.surveys
              ? { href: "/admin/surveys", label: "Open the survey desk" }
              : undefined
          }
          title={canManageDispatchDesk
            ? "No active survey dispatches"
            : "No surveys assigned"}
        />
      )}
      {!actor.capabilities.surveys ? null : (
        <p className="mt-6 text-sm text-slate-500">
          Need to review assignments?{" "}
          <Link className="font-semibold text-emerald-700 hover:underline" href="/admin/surveys">
            Open the survey desk
          </Link>
        </p>
      )}
    </div>
  );
}
