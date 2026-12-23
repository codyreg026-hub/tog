import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ClipboardList, FileText, MapPinned, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { formatKes } from "@/lib/format";
import { getOrderDocumentPresentation } from "@/lib/order-receipt-policy";
import { prisma } from "@/lib/prisma";
import { requirePageRoleLevel } from "@/lib/rbac";
import { parseStoredQuoteItems } from "@/lib/quote-items";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const orderBadgeClasses: Record<string, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-900",
  PENDING_PAYMENT: "border-amber-200 bg-amber-50 text-amber-900",
  PENDING_CASH: "border-amber-200 bg-amber-50 text-amber-900",
  PAID: "border-emerald-200 bg-emerald-50 text-emerald-800",
  PROCESSING: "border-emerald-200 bg-emerald-50 text-emerald-800",
  DISPATCHED: "border-sky-200 bg-sky-50 text-sky-800",
  DELIVERED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  CANCELLED: "border-slate-200 bg-slate-100 text-slate-600",
};

const surveyBadgeClasses: Record<string, string> = {
  REQUESTED: "border-amber-200 bg-amber-50 text-amber-900",
  SCHEDULED: "border-sky-200 bg-sky-50 text-sky-800",
  ASSIGNED: "border-indigo-200 bg-indigo-50 text-indigo-800",
  IN_PROGRESS: "border-violet-200 bg-violet-50 text-violet-800",
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  CANCELLED: "border-slate-200 bg-slate-100 text-slate-600",
};

const orderMilestones = [
  "Order placed",
  "Payment confirmed / pending cash",
  "Dispatched",
  "Delivered / completed",
];

const surveyMilestones = [
  "Survey requested",
  "Scheduling / technician assignment",
  "Site assessment / installation",
  "Completed",
];

const warrantyLabels: Record<string, string> = {
  PENDING_CONFIRMATION: "Warranty details pending",
  WARRANTY_REGISTERED: "Warranty registered",
  NO_WARRANTY: "No warranty recorded",
  NOT_APPLICABLE: "Warranty not applicable",
};

function orderMilestoneIndex(status: string): number {
  if (status === "PENDING") {
    return 0;
  }
  if (
    status === "PENDING_PAYMENT" ||
    status === "PENDING_CASH" ||
    status === "PAID" ||
    status === "PROCESSING"
  ) {
    return 1;
  }
  if (status === "DISPATCHED") {
    return 2;
  }
  if (status === "DELIVERED" || status === "COMPLETED") {
    return 3;
  }
  return -1;
}

function surveyMilestoneIndex(status: string): number {
  if (status === "REQUESTED") {
    return 0;
  }
  if (status === "SCHEDULED" || status === "ASSIGNED") {
    return 1;
  }
  if (status === "IN_PROGRESS") {
    return 2;
  }
  if (status === "COMPLETED") {
    return 3;
  }
  return -1;
}

function MilestoneList({
  label,
  milestones,
  currentIndex,
}: {
  label: string;
  milestones: string[];
  currentIndex: number;
}) {
  return (
    <ol aria-label={label} className="flex flex-wrap gap-2">
      {milestones.map((milestone, index) => {
        const stateClass =
          index < currentIndex
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : index === currentIndex
              ? "border-brand-border bg-brand-soft text-brand-ink"
              : "border-slate-200 bg-white text-slate-500";
        return (
          <li
            aria-current={index === currentIndex ? "step" : undefined}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium",
              stateClass,
            )}
            key={milestone}
          >
            {milestone}
          </li>
        );
      })}
    </ol>
  );
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-KE", { dateStyle: "medium" }).format(value);
}

export default async function CustomerDashboardPage() {
  const customer = await requirePageRoleLevel("CUSTOMER");
  if (customer.role !== "CUSTOMER") {
    redirect("/account");
  }
  const [orders, surveys, quotes] = await Promise.all([
    prisma.order.findMany({
      where: { deletedAt: null, customerId: customer.id },
      select: {
        id: true,
        orderNumber: true,
        receiptNumber: true,
        createdAt: true,
        paymentMethod: true,
        status: true,
        total: true,
        mpesaReceiptNumber: true,
        cashReceiptReference: true,
        items: {
          select: {
            id: true,
            itemType: true,
            quantity: true,
            unitPrice: true,
            serviceDescription: true,
            product: { select: { name: true } },
            kit: { select: { name: true } },
          },
        },
        installationRecord: {
          select: {
            commissioningStatus: true,
            commissionedAt: true,
            handedOverAt: true,
            warrantyStartAt: true,
            warrantyEndAt: true,
            warrantyNotes: true,
            handoverNotes: true,
            equipmentSerials: {
              select: { equipmentType: true, serialNumber: true },
              orderBy: { equipmentType: "asc" },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.siteSurveyBooking.findMany({
      where: { customerId: customer.id },
      select: {
        id: true,
        bookingReference: true,
        county: true,
        townOrEstate: true,
        preferredDate: true,
        coordinateSource: true,
        gpsAccuracyMeters: true,
        recommendedInverterKva: true,
        recommendedSolarKw: true,
        recommendedBatteryKwh: true,
        status: true,
        customerCompletionSummary: true,
        warrantyStatus: true,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.quote.findMany({
      where: {
        customerId: customer.id,
        status: { in: ["SENT", "ACCEPTED", "CONVERTED"] },
      },
      select: {
        id: true,
        quoteNumber: true,
        status: true,
        validUntil: true,
        updatedAt: true,
        subtotalKes: true,
        installationFee: true,
        total: true,
        itemsJson: true,
        notes: true,
        convertedOrder: {
          select: { orderNumber: true, receiptNumber: true, status: true },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <main className="min-h-[70vh] bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
              Customer portal
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
              Welcome, {customer.name}
            </h1>
            <p className="mt-2 text-slate-600">
              Track your solar orders and site survey requests in one place.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="bg-emerald-700 text-white hover:bg-emerald-800">
              <Link href="/calculator">Size my system</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/book-survey">Book a survey</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/account">Profile</Link>
            </Button>
          </div>
        </div>

        <section aria-labelledby="orders-heading" className="mt-9">
          <div className="mb-4 flex items-center gap-2">
            <ClipboardList aria-hidden="true" className="size-5 text-emerald-700" />
            <h2 className="text-xl font-bold text-slate-950" id="orders-heading">
              My Orders
            </h2>
          </div>
          {orders.length ? (
            <div className="grid gap-4">
              {orders.map((order) => {
                const documentPresentation = getOrderDocumentPresentation(
                  order.status,
                  order.receiptNumber,
                  order.orderNumber,
                );
                return (
                <Card className="gap-0 overflow-hidden border-slate-200 bg-white py-0" key={order.id}>
                  <CardHeader className="flex flex-col gap-3 border-b border-slate-100 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle className="text-base">{order.orderNumber}</CardTitle>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatDate(order.createdAt)} · {order.paymentMethod === "MPESA" ? "M-Pesa" : "Cash"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={orderBadgeClasses[order.status] ?? "border-slate-200 bg-slate-100 text-slate-700"} variant="outline">
                        {order.status.replaceAll("_", " ")}
                      </Badge>
                      <span className="font-bold text-slate-950">{formatKes(Number(order.total))}</span>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-4 px-5 py-4 sm:grid-cols-[1fr_auto]">
                    <div>
                      {orderMilestoneIndex(order.status) >= 0 ? (
                        <MilestoneList
                          currentIndex={orderMilestoneIndex(order.status)}
                          label={`Progress for order ${order.orderNumber}`}
                          milestones={orderMilestones}
                        />
                      ) : (
                        <p className="text-sm font-medium text-slate-600">
                          This order was cancelled.
                        </p>
                      )}
                      <ul className="grid gap-1.5 text-sm text-slate-700">
                        {order.items.map((item) => (
                          <li className="flex flex-wrap justify-between gap-x-4" key={item.id}>
                            <span>
                              {item.quantity} × {item.product?.name ?? item.kit?.name ?? item.serviceDescription ?? "Solar item"}
                              {item.itemType === "KIT" ? " (kit)" : ""}
                            </span>
                            <span className="text-slate-500">
                              {formatKes(Number(item.unitPrice) * item.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="text-sm text-slate-600 sm:max-w-64 sm:text-right">
                      <p>
                        {documentPresentation?.kind === "PAYMENT_RECEIPT"
                          ? order.paymentMethod === "MPESA"
                            ? order.mpesaReceiptNumber
                              ? `M-Pesa receipt: ${order.mpesaReceiptNumber}`
                              : "M-Pesa payment confirmed."
                            : order.cashReceiptReference
                              ? `Cash receipt: ${order.cashReceiptReference}`
                              : "Cash payment confirmed."
                          : documentPresentation?.kind === "PROFORMA"
                            ? order.paymentMethod === "MPESA"
                              ? "M-Pesa payment is pending confirmation."
                              : "Cash payment is due on delivery or at the office."
                            : "No receipt is available for this cancelled or failed order."}
                      </p>
                      {documentPresentation ? (
                        <Link
                          className="mt-2 inline-block font-medium text-brand-ink underline underline-offset-4"
                          href={`/orders/${encodeURIComponent(order.orderNumber)}/receipt`}
                        >
                          {documentPresentation.linkLabel}
                        </Link>
                      ) : null}
                    </div>
                    {order.installationRecord ? (
                      <section className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-4 text-sm sm:col-span-2">
                        <h3 className="font-semibold text-slate-900">
                          Installation &amp; warranty
                        </h3>
                        <p className="mt-1 text-slate-700">
                          Status:{" "}
                          {order.installationRecord.commissioningStatus.replaceAll(
                            "_",
                            " ",
                          )}
                          {order.installationRecord.handedOverAt
                            ? ` · Handed over ${formatDate(order.installationRecord.handedOverAt)}`
                            : ""}
                        </p>
                        {order.installationRecord.warrantyStartAt ||
                        order.installationRecord.warrantyEndAt ? (
                          <p className="mt-1 text-slate-700">
                            Warranty period:{" "}
                            {order.installationRecord.warrantyStartAt
                              ? formatDate(order.installationRecord.warrantyStartAt)
                              : "Not recorded"}{" "}
                            –{" "}
                            {order.installationRecord.warrantyEndAt
                              ? formatDate(order.installationRecord.warrantyEndAt)
                              : "Not recorded"}
                          </p>
                        ) : null}
                        {order.installationRecord.equipmentSerials.length > 0 ? (
                          <ul className="mt-2 grid gap-1 text-xs text-slate-700 sm:grid-cols-2">
                            {order.installationRecord.equipmentSerials.map(
                              (equipment) => (
                                <li key={`${equipment.equipmentType}-${equipment.serialNumber}`}>
                                  {equipment.equipmentType.replaceAll("_", " ")} serial:{" "}
                                  <span className="font-mono">{equipment.serialNumber}</span>
                                </li>
                              ),
                            )}
                          </ul>
                        ) : null}
                        {order.installationRecord.warrantyNotes ? (
                          <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                            Warranty notes: {order.installationRecord.warrantyNotes}
                          </p>
                        ) : null}
                        {order.installationRecord.handoverNotes ? (
                          <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                            Handover notes: {order.installationRecord.handoverNotes}
                          </p>
                        ) : null}
                      </section>
                    ) : null}
                  </CardContent>
                </Card>
                );
              })}
            </div>
          ) : (
            <SmartPromptBanner
              description="Browse solar equipment and kits when you are ready to plan a purchase."
              primaryAction={{ href: "/shop", label: "Browse the shop" }}
              title="Your orders will appear here"
            />
          )}
        </section>

        <section aria-labelledby="quotes-heading" className="mt-10">
          <div className="mb-4 flex items-center gap-2">
            <FileText aria-hidden="true" className="size-5 text-emerald-700" />
            <h2 className="text-xl font-bold text-slate-950" id="quotes-heading">
              My Custom Quotes
            </h2>
          </div>
          {quotes.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {quotes.map((quote) => (
                <Card className="border-slate-200 bg-white" key={quote.id}>
                  <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                    <div>
                      <CardTitle className="text-base">{quote.quoteNumber}</CardTitle>
                      <p className="mt-1 text-sm text-slate-500">
                        Updated {formatDate(quote.updatedAt)} · Valid until{" "}
                        {formatDate(quote.validUntil)}
                      </p>
                    </div>
                    <Badge
                      className={
                        quote.status === "ACCEPTED"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : quote.status === "CONVERTED"
                            ? "border-sky-200 bg-sky-50 text-sky-800"
                            : "border-amber-200 bg-amber-50 text-amber-900"
                      }
                      variant="outline"
                    >
                      {quote.status}
                    </Badge>
                  </CardHeader>
                  <CardContent className="grid gap-3 text-sm text-slate-700">
                    <ul className="grid gap-1">
                      {parseStoredQuoteItems(quote.itemsJson).map((line, index) => (
                        <li
                          className="flex flex-wrap justify-between gap-x-4"
                          key={`${quote.id}-${index}`}
                        >
                          <span>
                            {line.quantity} × {line.description}
                          </span>
                          <span className="text-slate-500">
                            {formatKes(Number(line.unitPrice) * line.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {quote.installationFee.gt(0) ? (
                      <p>
                        Installation: {formatKes(Number(quote.installationFee))}
                      </p>
                    ) : null}
                    {quote.notes ? (
                      <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3 text-slate-600">
                        {quote.notes}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      <span className="font-bold text-slate-950">
                        Total {formatKes(Number(quote.total))}
                      </span>
                      {quote.convertedOrder?.orderNumber &&
                      getOrderDocumentPresentation(
                        quote.convertedOrder.status,
                        quote.convertedOrder.receiptNumber,
                        quote.convertedOrder.orderNumber,
                      ) ? (
                        <Link
                          className="font-medium text-brand-ink underline underline-offset-4"
                          href={`/orders/${encodeURIComponent(quote.convertedOrder.orderNumber)}/receipt`}
                        >
                          {
                            getOrderDocumentPresentation(
                              quote.convertedOrder.status,
                              quote.convertedOrder.receiptNumber,
                              quote.convertedOrder.orderNumber,
                            )?.linkLabel
                          }
                        </Link>
                      ) : null}
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={`/quotes/${encodeURIComponent(quote.quoteNumber)}/document`}
                        >
                          View / Print PDF
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <SmartPromptBanner
              description="Custom engineering quotes sent to you will appear here."
              primaryAction={{ href: "/book-survey", label: "Request a site assessment" }}
              title="No custom quotes yet"
            />
          )}
        </section>

        <section aria-labelledby="surveys-heading" className="mt-10">
          <div className="mb-4 flex items-center gap-2">
            <MapPinned aria-hidden="true" className="size-5 text-emerald-700" />
            <h2 className="text-xl font-bold text-slate-950" id="surveys-heading">
              My Site Surveys
            </h2>
          </div>
          {surveys.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {surveys.map((survey) => (
                <Card className="border-slate-200 bg-white" key={survey.id}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <CardTitle className="text-base">{survey.bookingReference}</CardTitle>
                        <p className="mt-1 text-sm text-slate-600">
                          {survey.county} · {survey.townOrEstate}
                        </p>
                      </div>
                      <Badge className={surveyBadgeClasses[survey.status] ?? "border-slate-200 bg-slate-100 text-slate-700"} variant="outline">
                        {survey.status.replaceAll("_", " ")}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-3 text-sm text-slate-600">
                    {surveyMilestoneIndex(survey.status) >= 0 ? (
                      <MilestoneList
                        currentIndex={surveyMilestoneIndex(survey.status)}
                        label={`Progress for survey ${survey.bookingReference}`}
                        milestones={surveyMilestones}
                      />
                    ) : (
                      <p className="font-medium text-slate-600">
                        This survey request was cancelled.
                      </p>
                    )}
                    <p>Preferred date: {formatDate(survey.preferredDate)}</p>
                    <div className="flex flex-wrap gap-2">
                      <Badge className="border-slate-200 bg-slate-50 text-slate-700" variant="outline">
                        {survey.coordinateSource === "GPS_DEVICE"
                          ? `GPS verified${survey.gpsAccuracyMeters ? ` · ±${survey.gpsAccuracyMeters} m` : ""}`
                          : survey.coordinateSource === "MAP_PIN_SELECTED"
                            ? "Map pin selected"
                            : "Location unverified"}
                      </Badge>
                    </div>
                    <p>
                      System estimate:{" "}
                      {survey.recommendedInverterKva
                        ? `${Number(survey.recommendedInverterKva)} kVA inverter`
                        : "Inverter to be assessed"}
                      {survey.recommendedSolarKw
                        ? ` · ${Number(survey.recommendedSolarKw)} kW solar`
                        : ""}
                      {survey.recommendedBatteryKwh
                        ? ` · ${Number(survey.recommendedBatteryKwh)} kWh battery`
                        : ""}
                    </p>
                    {survey.status === "COMPLETED" ? (
                      <div className="grid gap-2 rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-slate-700">
                        {survey.customerCompletionSummary ? (
                          <p>
                            <span className="font-semibold">
                              Completion summary:{" "}
                            </span>
                            {survey.customerCompletionSummary}
                          </p>
                        ) : null}
                        {survey.warrantyStatus ? (
                          <p>
                            <span className="font-semibold">Warranty: </span>
                            {warrantyLabels[survey.warrantyStatus] ??
                              "Status not available"}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <SmartPromptBanner
              description="Book an engineer visit for a site-specific system assessment."
              primaryAction={{ href: "/book-survey", label: "Request a survey" }}
              title="No site surveys booked"
            />
          )}
        </section>

        <div className="mt-10 grid gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-5 sm:grid-cols-3">
          <Link className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 font-semibold text-slate-800 hover:text-emerald-800" href="/calculator">
            <span className="flex items-center gap-2"><Sun className="size-4" /> Solar calculator</span>
            <ArrowRight className="size-4" />
          </Link>
          <Link className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 font-semibold text-slate-800 hover:text-emerald-800" href="/shop">
            <span>Shop solar equipment</span>
            <ArrowRight className="size-4" />
          </Link>
          <Link className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 font-semibold text-slate-800 hover:text-emerald-800" href="/book-survey">
            <span>Book a site survey</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </main>
  );
}
