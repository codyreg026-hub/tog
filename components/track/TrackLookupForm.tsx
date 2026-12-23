"use client";

import { useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const orderStatuses = [
  "PENDING_PAYMENT",
  "PENDING_CASH",
  "PAID",
  "DISPATCHED",
  "DELIVERED",
  "CANCELLED",
] as const;
const surveyStatuses = [
  "REQUESTED",
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;
const milestoneSchema = z.object({
  label: z.string(),
  state: z.enum(["COMPLETE", "CURRENT", "UPCOMING"]),
  date: z.string().nullable(),
});

const trackingResultSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("ORDER"),
    reference: z.string(),
    status: z.enum(orderStatuses),
    receiptAccessToken: z.string().nullable(),
    paymentReference: z.string().nullable(),
    milestones: z.array(milestoneSchema),
  }),
  z.object({
    type: z.literal("SURVEY"),
    reference: z.string(),
    status: z.enum(surveyStatuses),
    county: z.string(),
    townOrEstate: z.string(),
    preferredDate: z.string(),
    coordinateVerification: z.enum([
      "GPS_DEVICE",
      "MAP_PIN_SELECTED",
      "UNVERIFIED",
    ]),
    milestones: z.array(milestoneSchema),
    completionSummary: z.string().nullable().optional(),
    warrantyStatus: z
      .enum([
        "PENDING_CONFIRMATION",
        "WARRANTY_REGISTERED",
        "NO_WARRANTY",
        "NOT_APPLICABLE",
      ])
      .nullable()
      .optional(),
  }),
]);

type TrackingResult = z.infer<typeof trackingResultSchema>;
type RecordType = "ORDER" | "SURVEY";

const statusClasses: Record<string, string> = {
  PENDING_PAYMENT: "border-amber-300 bg-amber-50 text-amber-900",
  PENDING_CASH: "border-amber-300 bg-amber-50 text-amber-900",
  PAID: "border-emerald-300 bg-emerald-50 text-emerald-900",
  DISPATCHED: "border-sky-300 bg-sky-50 text-sky-900",
  DELIVERED: "border-emerald-300 bg-emerald-50 text-emerald-900",
  CANCELLED: "border-slate-300 bg-slate-100 text-slate-700",
  REQUESTED: "border-amber-300 bg-amber-50 text-amber-900",
  SCHEDULED: "border-sky-300 bg-sky-50 text-sky-900",
  IN_PROGRESS: "border-amber-300 bg-amber-50 text-amber-900",
  COMPLETED: "border-emerald-300 bg-emerald-50 text-emerald-900",
};

const milestoneClasses = {
  COMPLETE: "border-emerald-600 bg-emerald-600 text-white",
  CURRENT: "border-amber-500 bg-amber-50 text-amber-900",
  UPCOMING: "border-slate-300 bg-white text-slate-500",
} as const;

function coordinateLabel(source: "GPS_DEVICE" | "MAP_PIN_SELECTED" | "UNVERIFIED") {
  if (source === "GPS_DEVICE") {
    return "GPS verified";
  }
  if (source === "MAP_PIN_SELECTED") {
    return "Map pin selected";
  }
  return "Address only · unverified";
}

function formatMilestoneDate(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeZone: "Africa/Nairobi",
  }).format(date);
}

function warrantyLabel(status: NonNullable<
  Extract<TrackingResult, { type: "SURVEY" }>["warrantyStatus"]
>): string {
  switch (status) {
    case "PENDING_CONFIRMATION":
      return "Warranty details pending confirmation";
    case "WARRANTY_REGISTERED":
      return "Warranty registered";
    case "NO_WARRANTY":
      return "No warranty recorded";
    case "NOT_APPLICABLE":
      return "Warranty not applicable";
  }
}

function formattedDate(value: string) {
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "long",
    timeZone: "Africa/Nairobi",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

export function TrackLookupForm() {
  const [recordType, setRecordType] = useState<RecordType>("ORDER");
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submitLookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recordType, reference, phone }),
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        const errorResult = z.object({ error: z.string() }).safeParse(payload);
        setError(
          errorResult.success
            ? errorResult.data.error
            : "Unable to look up that reference.",
        );
        return;
      }

      const parsed = trackingResultSchema.safeParse(payload);
      if (!parsed.success) {
        setError("The tracking service returned an unexpected response.");
        return;
      }
      setResult(parsed.data);
    } catch {
      console.error("Unable to submit a public tracking lookup.");
      setError("Tracking is temporarily unavailable. Please try again shortly.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.8fr)]">
      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle>Find your order or survey</CardTitle>
          <p className="text-sm leading-6 text-slate-600">
            Enter your reference and the Kenyan mobile number on the booking.
          </p>
        </CardHeader>
        <CardContent>
          <form className="space-y-5" onSubmit={submitLookup}>
            <div className="space-y-2">
              <label className="text-sm font-medium leading-none" htmlFor="recordType">
                What would you like to track?
              </label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                id="recordType"
                onChange={(event) =>
                  setRecordType(event.currentTarget.value as RecordType)
                }
                value={recordType}
              >
                <option value="ORDER">An order</option>
                <option value="SURVEY">A site survey</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium leading-none" htmlFor="trackingReference">
                {recordType === "ORDER"
                  ? "Order ID or order reference"
                  : "Site survey booking reference"}
              </label>
              <Input
                autoComplete="off"
                id="trackingReference"
                onChange={(event) => setReference(event.currentTarget.value)}
                placeholder={
                  recordType === "ORDER" ? "e.g. ORD-..." : "e.g. SUR-..."
                }
                required
                value={reference}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium leading-none" htmlFor="trackingPhone">
                Kenyan mobile number
              </label>
              <Input
                autoComplete="tel"
                id="trackingPhone"
                inputMode="tel"
                onChange={(event) => setPhone(event.currentTarget.value)}
                placeholder="0712 345 678 or +254712345678"
                required
                value={phone}
              />
            </div>
            {error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
                {error}
              </p>
            ) : null}
            <Button className="w-full sm:w-auto" disabled={isSubmitting} type="submit">
              {isSubmitting ? "Checking..." : "Track Order or Survey"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card aria-live="polite" className="border-emerald-200 bg-emerald-50/50 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg">Tracking details</CardTitle>
        </CardHeader>
        <CardContent>
          {result ? (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {result.type === "ORDER" ? "Order reference" : "Booking reference"}
                </p>
                <p className="mt-1 break-all font-bold text-slate-950">
                  {result.reference}
                </p>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Current status
                </p>
                <Badge
                  className={statusClasses[result.status]}
                  variant="outline"
                >
                  {result.status.replaceAll("_", " ")}
                </Badge>
              </div>
              <ol
                aria-label={
                  result.type === "ORDER"
                    ? "Order progress"
                    : "Survey progress"
                }
                className="space-y-3 border-t border-emerald-200 pt-4"
              >
                {result.milestones.map((milestone, index) => (
                  <li
                    className="flex items-start gap-3"
                    key={`${milestone.label}-${index}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${milestoneClasses[milestone.state]}`}
                    >
                      {milestone.state === "COMPLETE" ? "✓" : index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-900">
                        {milestone.label}
                      </span>
                      {formatMilestoneDate(milestone.date) ? (
                        <span className="text-xs text-slate-500">
                          {formatMilestoneDate(milestone.date)}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
              {result.type === "ORDER" ? (
                <>
                  <div className="border-t border-emerald-200 pt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Payment / receipt reference
                    </p>
                    <p className="mt-1 break-all text-sm font-medium text-slate-900">
                      {result.paymentReference ?? "No receipt recorded yet"}
                    </p>
                  </div>
                  {result.status !== "CANCELLED" &&
                  result.receiptAccessToken ? (
                    <Button asChild className="w-full" variant="outline">
                      <Link
                        href={`/orders/${encodeURIComponent(result.reference)}/receipt?access=${encodeURIComponent(result.receiptAccessToken)}`}
                      >
                        {result.status === "PENDING_PAYMENT" ||
                        result.status === "PENDING_CASH"
                          ? "View proforma invoice"
                          : "View payment receipt"}
                      </Link>
                    </Button>
                  ) : null}
                </>
              ) : (
                <>
                  <p className="text-sm text-slate-700">
                    Location:{" "}
                    <span className="font-semibold">
                      {result.townOrEstate}, {result.county}
                    </span>
                  </p>
                  <p className="text-sm text-slate-700">
                    Preferred survey date:{" "}
                    <span className="font-semibold">
                      {formattedDate(result.preferredDate)}
                    </span>
                  </p>
                  <p className="border-t border-emerald-200 pt-3 text-sm text-slate-700">
                    Coordinate verification:{" "}
                    <span className="font-semibold">
                      {coordinateLabel(result.coordinateVerification)}
                    </span>
                  </p>
                  {result.status === "COMPLETED" &&
                  (result.completionSummary ||
                    (result.warrantyStatus &&
                      result.warrantyStatus !== "NOT_APPLICABLE")) ? (
                    <div className="space-y-2 border-t border-emerald-200 pt-3">
                      {result.completionSummary ? (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Completion summary
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                            {result.completionSummary}
                          </p>
                        </div>
                      ) : null}
                      {result.warrantyStatus &&
                      result.warrantyStatus !== "NOT_APPLICABLE" ? (
                        <p className="text-sm text-slate-700">
                          {warrantyLabel(result.warrantyStatus)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}
              <p className="border-t border-emerald-200 pt-3 text-xs leading-5 text-slate-500">
                This public tracker does not display internal notes, full
                addresses, or exact map coordinates.
              </p>
            </div>
          ) : (
            <p className="text-sm leading-6 text-slate-600">
              Your order status and receipt reference, or survey schedule and
              location verification, will appear here after a successful lookup.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
