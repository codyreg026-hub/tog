import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import {
  approveOrderRefundAction,
  cancelOrderAction,
  confirmCashOrderAction,
  rejectOrderRefundAction,
  recordEtimsCreditNoteNumberAction,
  recordEtimsInvoiceNumberAction,
  requestOrderRefundAction,
  updateOrderInstallationAction,
  updateOrderFulfillmentAction,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { formatKes } from "@/lib/format";
import { canRecordEtimsNumbers } from "@/lib/etims";
import { prisma } from "@/lib/prisma";
import { requirePageCapability } from "@/lib/rbac";
import {
  canConfirmCashPayments,
  canInitiateRefundRequest,
  getRefundBalance,
  getRefundDecisionStatus,
  getOrderCancellationKind,
  ORDER_CANCELLATION_REASON_CODES,
  REFUND_REASON_CODES,
} from "@/lib/order-workflows";
import { ETIMS_CREDIT_NOTE_REASON_CODES } from "@/lib/etims";
import {
  COMMISSIONING_STATUSES,
  EQUIPMENT_SERIAL_TYPES,
} from "@/lib/installation-records";
import { hasMinRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

const orderStatuses = [
  "PENDING",
  "PENDING_CASH",
  "PENDING_PAYMENT",
  "PAID",
  "PROCESSING",
  "DISPATCHED",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
] as const;

const statusClassNames: Record<string, string> = {
  PENDING_CASH: "border-amber-200 bg-amber-50 text-amber-900",
  PENDING_PAYMENT: "border-amber-200 bg-amber-50 text-amber-900",
  PAID: "border-emerald-200 bg-emerald-50 text-emerald-800",
  PROCESSING: "border-emerald-200 bg-emerald-50 text-emerald-800",
  DISPATCHED: "border-sky-200 bg-sky-50 text-sky-800",
  DELIVERED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  CANCELLED: "border-slate-200 bg-slate-100 text-slate-700",
};

const refundStatusClassNames: Record<string, string> = {
  PENDING_APPROVAL: "border-amber-200 bg-amber-50 text-amber-900",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  REJECTED: "border-red-200 bg-red-50 text-red-800",
};

type SearchParams = { status?: string | string[] };

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-KE", { dateStyle: "medium" }).format(value);
}

function dateInputValue(value: Date | null | undefined): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePageCapability("orders");
  const params = await searchParams;
  const requestedStatus = firstValue(params.status);
  const status = orderStatuses.find((value) => value === requestedStatus);
  const canRecordEtims = canRecordEtimsNumbers(actor.role);
  const isRefundApprover = actor.role === "SUPER_ADMIN";
  const [orders, missingEtimsInvoiceCount, pendingRefundCount] = await Promise.all([
    prisma.order.findMany({
    where: {
      deletedAt: null,
      ...(status ? { status } : {}),
    },
    include: {
      items: {
        include: {
          product: { select: { name: true } },
          kit: { select: { name: true } },
        },
      },
      refunds: {
        include: {
          requestedBy: { select: { id: true, name: true } },
          approvedBy: { select: { name: true } },
        },
        orderBy: { requestedAt: "desc" },
      },
      installationRecord: {
        include: {
          equipmentSerials: {
            select: { equipmentType: true, serialNumber: true },
            orderBy: { equipmentType: "asc" },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    }),
    canRecordEtims
      ? prisma.order.count({
          where: {
            deletedAt: null,
            paidAt: { not: null },
            etimsInvoiceNumber: null,
          },
        })
      : Promise.resolve(0),
    isRefundApprover
      ? prisma.refund.count({ where: { status: "PENDING_APPROVAL" } })
      : Promise.resolve(0),
  ]);
  const canConfirmCash = canConfirmCashPayments(actor.role);
  const canRequestRefund = canInitiateRefundRequest(
    actor.role,
    actor.capabilities,
  );
  const canManageInstallation = hasMinRole(actor.role, "SALES_AGENT");

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
            Sales desk
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Orders</h1>
          <p className="mt-2 text-slate-600">View customer orders and update fulfillment progress.</p>
        </div>
        <form action="/admin/orders" className="flex gap-2" method="get">
          <label className="sr-only" htmlFor="status-filter">Filter orders by status</label>
          <select
            className="h-10 min-w-48 rounded-md border border-slate-200 bg-white px-3 text-sm"
            defaultValue={status ?? ""}
            id="status-filter"
            name="status"
          >
            <option value="">All tracked statuses</option>
            {orderStatuses.map((value) => (
              <option key={value} value={value}>{value.replaceAll("_", " ")}</option>
            ))}
          </select>
          <Button size="sm" type="submit" variant="outline">Filter</Button>
        </form>
      </div>

      {isRefundApprover ? (
        <p className="mb-5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-950">
          Refund requests must be initiated by an L3 Operations Manager with
          Orders and Refunds access. Super Admins review pending requests; an
          approver cannot approve or reject their own request. Process any
          external M-Pesa or cash payout only after approval.
        </p>
      ) : null}
      {canRecordEtims && missingEtimsInvoiceCount > 0 ? (
        <SmartPromptBanner
          className="mb-4"
          description={`${missingEtimsInvoiceCount} paid order${missingEtimsInvoiceCount === 1 ? "" : "s"} do not yet have an eTIMS invoice number recorded. Verify the KRA-issued invoice before closing out each payment record.`}
          primaryAction={{ href: "/admin/orders", label: "Review paid orders" }}
          title="eTIMS invoice references need attention"
          variant="warning"
        />
      ) : null}
      {isRefundApprover && pendingRefundCount > 0 ? (
        <SmartPromptBanner
          className="mb-4"
          description={`${pendingRefundCount} refund request${pendingRefundCount === 1 ? "" : "s"} await independent L4 review. Verify the requester, reason, reserved balance, and supporting evidence before approving or rejecting.`}
          primaryAction={{ href: "/admin/orders", label: "Review refund requests" }}
          title="Pending L4 refund approvals"
          variant="warning"
        />
      ) : null}

      {orders.length ? (
        <div className="grid gap-4">
          {orders.map((order) => {
            const cancellationKind = getOrderCancellationKind(
              actor.role,
              order.status,
            );
            const refundableBalance = getRefundBalance(
              order.total,
              order.refunds,
            );
            return (
              <Card className="gap-0 border-slate-200 bg-white py-0" key={order.id}>
              <CardHeader className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">{order.orderNumber}</CardTitle>
                  <p className="mt-1 text-sm text-slate-600">
                    {order.customerName} · {order.customerEmail} · {order.customerPhone}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatDate(order.createdAt)} · {order.deliveryCounty} · {order.paymentMethod === "MPESA" ? "M-Pesa" : "Cash"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge className={statusClassNames[order.status] ?? "border-slate-200 bg-slate-100 text-slate-700"} variant="outline">
                    {order.status.replaceAll("_", " ")}
                  </Badge>
                  <span className="font-bold text-slate-950">{formatKes(Number(order.total))}</span>
                </div>
              </CardHeader>
              <CardContent className="grid gap-5 px-5 py-4 lg:grid-cols-[1fr_19rem]">
                <div className="grid content-start gap-3">
                  <p className="text-sm text-slate-600">{order.deliveryAddress}</p>
                  <ul className="grid gap-1 text-sm text-slate-700">
                    {order.items.map((item) => (
                      <li className="flex justify-between gap-4" key={item.id}>
                        <span>
                          {item.quantity} × {item.product?.name ?? item.kit?.name ?? item.serviceDescription ?? "Solar item"}
                          {item.itemType === "KIT" ? " (kit)" : ""}
                        </span>
                        <span>{formatKes(Number(item.unitPrice) * item.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                  {order.mpesaReceiptNumber ? (
                    <p className="text-xs text-slate-500">M-Pesa receipt: {order.mpesaReceiptNumber}</p>
                  ) : null}
                  {order.cashReceiptReference ? (
                    <p className="text-xs text-slate-500">Cash receipt: {order.cashReceiptReference}</p>
                  ) : null}
                  {order.etimsInvoiceNumber ? (
                    <p className="text-xs text-slate-500">
                      eTIMS invoice #: {order.etimsInvoiceNumber}
                    </p>
                  ) : null}
                  {order.etimsCreditNoteNumber ? (
                    <p className="text-xs text-slate-500">
                      eTIMS credit note #: {order.etimsCreditNoteNumber}
                    </p>
                  ) : null}
                  {order.refunds.length ? (
                    <section className="rounded-lg border border-slate-200 bg-white p-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Refund history
                      </h3>
                      <ul className="mt-2 grid gap-2 text-xs">
                        {order.refunds.map((refund) => (
                          <li className="border-t border-slate-100 pt-2" key={refund.id}>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-slate-800">
                                {formatKes(Number(refund.amount))} · {refund.method === "MPESA" ? "M-Pesa" : "Cash"}
                              </p>
                              <Badge
                                className={refundStatusClassNames[refund.status]}
                                variant="outline"
                              >
                                {refund.status.replaceAll("_", " ")}
                              </Badge>
                            </div>
                            <p className="mt-1 text-slate-500">
                              Request ref: {refund.reference} · Requested by {refund.requestedBy.name} · {formatDate(refund.requestedAt)}
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-slate-600">
                              Reason: {refund.reasonCode.replaceAll("_", " ")} · {refund.reason}
                            </p>
                            {refund.approvedBy ? (
                              <p className="mt-1 text-emerald-800">
                                Approved by {refund.approvedBy.name} · {refund.approvedAt ? formatDate(refund.approvedAt) : ""}
                              </p>
                            ) : null}
                            {refund.rejectionReason ? (
                              <p className="mt-1 whitespace-pre-wrap text-red-800">
                                Rejection reason: {refund.rejectionReason}
                              </p>
                            ) : null}
                            {refund.status === "PENDING_APPROVAL" && isRefundApprover ? (
                              getRefundDecisionStatus(
                                actor.role,
                                actor.id,
                                refund.requestedById,
                                refund.status,
                                "APPROVE",
                              ) === "APPROVED" ? (
                                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                  <AdminActionForm
                                    action={approveOrderRefundAction}
                                    submitLabel="Approve refund"
                                  >
                                    <input name="id" type="hidden" value={refund.id} />
                                  </AdminActionForm>
                                  <AdminActionForm
                                    action={rejectOrderRefundAction}
                                    submitClassName="border border-red-200 text-red-700 hover:bg-red-50"
                                    submitLabel="Reject refund"
                                  >
                                    <input name="id" type="hidden" value={refund.id} />
                                    <label className="grid gap-1 text-xs font-semibold text-slate-600">
                                      Rejection reason
                                      <textarea
                                        className="min-h-16 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                                        maxLength={5000}
                                        minLength={3}
                                        name="rejectionReason"
                                        required
                                      />
                                    </label>
                                  </AdminActionForm>
                                </div>
                              ) : (
                                <p className="mt-2 text-red-700">
                                  You cannot review your own refund request.
                                </p>
                              )
                            ) : null}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 border-t border-slate-100 pt-2 text-xs font-semibold text-slate-700">
                        Approved total: {formatKes(Number(order.refundedTotal))}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-700">
                        Available balance (pending requests reserved): {formatKes(Number(refundableBalance))}
                      </p>
                    </section>
                  ) : null}
                </div>
                <div className="grid content-start gap-3 rounded-xl bg-slate-50 p-3">
                  {canRecordEtims && order.paidAt ? (
                    <section className="grid gap-3 border-b border-slate-200 pb-3">
                      <p className="text-xs leading-5 text-slate-600">
                        Record the externally issued KRA eTIMS reference. This
                        does not issue an invoice or credit note through the app.
                      </p>
                      <AdminActionForm
                        action={recordEtimsInvoiceNumberAction}
                        className="gap-2"
                        submitLabel={
                          order.etimsInvoiceNumber
                            ? "Update eTIMS invoice #"
                            : "Record eTIMS invoice #"
                        }
                      >
                        <input name="id" type="hidden" value={order.id} />
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          eTIMS invoice number
                          <Input
                            defaultValue={order.etimsInvoiceNumber ?? ""}
                            maxLength={191}
                            name="invoiceNumber"
                            required
                          />
                        </label>
                      </AdminActionForm>
                      {Number(order.refundedTotal) > 0 ? (
                        <AdminActionForm
                          action={recordEtimsCreditNoteNumberAction}
                          className="gap-2"
                          submitLabel={
                            order.etimsCreditNoteNumber
                              ? "Update eTIMS credit note #"
                              : "Record eTIMS credit note #"
                          }
                        >
                          <input name="id" type="hidden" value={order.id} />
                          <label className="grid gap-1 text-xs font-semibold text-slate-600">
                            eTIMS credit note number
                            <Input
                              defaultValue={order.etimsCreditNoteNumber ?? ""}
                              maxLength={191}
                              name="creditNoteNumber"
                              required
                            />
                          </label>
                          <label className="grid gap-1 text-xs font-semibold text-slate-600">
                            Credit note reason code
                            <select
                              className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                              defaultValue=""
                              name="reasonCode"
                              required
                            >
                              <option disabled value="">
                                Select reason
                              </option>
                              {ETIMS_CREDIT_NOTE_REASON_CODES.map((code) => (
                                <option key={code} value={code}>
                                  {code.replaceAll("_", " ")}
                                </option>
                              ))}
                            </select>
                          </label>
                        </AdminActionForm>
                      ) : null}
                    </section>
                  ) : null}
                  {order.status === "PAID" ? (
                    <AdminActionForm
                      action={updateOrderFulfillmentAction}
                      submitLabel="Mark dispatched"
                    >
                      <input name="id" type="hidden" value={order.id} />
                      <input name="status" type="hidden" value="DISPATCHED" />
                    </AdminActionForm>
                  ) : order.status === "DISPATCHED" ? (
                    <AdminActionForm
                      action={updateOrderFulfillmentAction}
                      submitLabel="Mark delivered"
                    >
                      <input name="id" type="hidden" value={order.id} />
                      <input name="status" type="hidden" value="DELIVERED" />
                    </AdminActionForm>
                  ) : null}
                  {canManageInstallation &&
                  ["PAID", "PROCESSING", "DISPATCHED", "DELIVERED", "COMPLETED"].includes(order.status) ? (
                    <section className="grid gap-3 border-t border-slate-200 pt-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          Commissioning &amp; warranty handover
                        </h3>
                        <p className="mt-1 text-xs leading-5 text-slate-600">
                          Record verified serials, warranty dates, commissioning,
                          and customer handover. Every save is audited.
                        </p>
                      </div>
                      <AdminActionForm
                        action={updateOrderInstallationAction}
                        submitLabel="Save handover record"
                      >
                        <input name="id" type="hidden" value={order.id} />
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Commissioning status
                          <select
                            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                            defaultValue={
                              order.installationRecord?.commissioningStatus ??
                              "NOT_STARTED"
                            }
                            name="commissioningStatus"
                          >
                            {COMMISSIONING_STATUSES.map((value) => (
                              <option key={value} value={value}>
                                {value.replaceAll("_", " ")}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className="grid gap-1 text-xs font-semibold text-slate-600">
                            Commissioned on
                            <Input
                              defaultValue={dateInputValue(
                                order.installationRecord?.commissionedAt,
                              )}
                              name="commissionedAt"
                              type="date"
                            />
                          </label>
                          <label className="grid gap-1 text-xs font-semibold text-slate-600">
                            Customer handover on
                            <Input
                              defaultValue={dateInputValue(
                                order.installationRecord?.handedOverAt,
                              )}
                              name="handedOverAt"
                              type="date"
                            />
                          </label>
                        </div>
                        {EQUIPMENT_SERIAL_TYPES.map((equipmentType) => {
                          const fieldName = {
                            INVERTER: "inverterSerials",
                            BATTERY: "batterySerials",
                            SOLAR_PANEL: "panelSerials",
                          }[equipmentType];
                          const label = {
                            INVERTER: "Inverter serial numbers",
                            BATTERY: "Battery serial numbers",
                            SOLAR_PANEL: "Solar panel serial numbers",
                          }[equipmentType];
                          return (
                            <label
                              className="grid gap-1 text-xs font-semibold text-slate-600"
                              key={equipmentType}
                            >
                              {label} · one per line
                              <textarea
                                className="min-h-16 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
                                defaultValue={
                                  order.installationRecord?.equipmentSerials
                                    .filter(
                                      (equipment) =>
                                        equipment.equipmentType === equipmentType,
                                    )
                                    .map((equipment) => equipment.serialNumber)
                                    .join("\n") ?? ""
                                }
                                maxLength={20_000}
                                name={fieldName}
                              />
                            </label>
                          );
                        })}
                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className="grid gap-1 text-xs font-semibold text-slate-600">
                            Warranty starts
                            <Input
                              defaultValue={dateInputValue(
                                order.installationRecord?.warrantyStartAt,
                              )}
                              name="warrantyStartAt"
                              type="date"
                            />
                          </label>
                          <label className="grid gap-1 text-xs font-semibold text-slate-600">
                            Warranty ends
                            <Input
                              defaultValue={dateInputValue(
                                order.installationRecord?.warrantyEndAt,
                              )}
                              name="warrantyEndAt"
                              type="date"
                            />
                          </label>
                        </div>
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Warranty notes
                          <textarea
                            className="min-h-16 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
                            defaultValue={
                              order.installationRecord?.warrantyNotes ?? ""
                            }
                            maxLength={3000}
                            name="warrantyNotes"
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Handover notes
                          <textarea
                            className="min-h-16 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
                            defaultValue={
                              order.installationRecord?.handoverNotes ?? ""
                            }
                            maxLength={3000}
                            name="handoverNotes"
                          />
                        </label>
                      </AdminActionForm>
                    </section>
                  ) : null}
                  {order.status === "PENDING_CASH" && order.paymentMethod === "CASH" ? (
                    canConfirmCash ? (
                      <AdminActionForm
                        action={confirmCashOrderAction}
                        submitLabel="Confirm cash received"
                      >
                        <input name="id" type="hidden" value={order.id} />
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Physical receipt / reference
                          <Input
                            autoComplete="off"
                            maxLength={191}
                            minLength={2}
                            name="cashReceiptReference"
                            required
                          />
                        </label>
                      </AdminActionForm>
                    ) : (
                      <p className="text-xs leading-5 text-slate-600">
                        Cash confirmation requires an Operations Manager or Super Admin.
                      </p>
                    )
                  ) : null}
                  {order.status === "PENDING_PAYMENT" ? (
                    <p className="text-xs leading-5 text-slate-600">
                      Awaiting M-Pesa confirmation. Payment status is updated by the Daraja callback.
                    </p>
                  ) : null}
                  {cancellationKind ? (
                    <AdminActionForm
                      action={cancelOrderAction}
                      submitClassName="border border-red-200 text-red-700 hover:bg-red-50"
                      submitLabel="Cancel order"
                    >
                      <input name="id" type="hidden" value={order.id} />
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Cancellation reason code
                        <select
                          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                          name="reasonCode"
                          required
                        >
                          {ORDER_CANCELLATION_REASON_CODES.map((code) => (
                            <option key={code} value={code}>
                              {code.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Additional details (optional)
                        <textarea
                          className="min-h-16 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                          maxLength={1000}
                          name="reasonNote"
                        />
                      </label>
                      <p className="text-xs leading-5 text-slate-600">
                        {cancellationKind === "PAID"
                          ? "Cancelling restores the paid order's stock."
                          : "This order has not been paid; cancellation will not change stock."}
                      </p>
                    </AdminActionForm>
                  ) : null}
                  {order.status === "PAID" && refundableBalance.gt(0) && canRequestRefund ? (
                    <AdminActionForm
                      action={requestOrderRefundAction}
                      className="gap-3 border-t border-slate-200 pt-3"
                      submitLabel="Request refund approval"
                    >
                      <input name="id" type="hidden" value={order.id} />
                      <p className="text-xs font-semibold text-slate-700">
                        Available refund balance: {formatKes(Number(refundableBalance))}
                      </p>
                      <p className="text-xs leading-5 text-slate-600">
                        This submits a pending request and reserves the amount.
                        No M-Pesa or cash payout occurs until a Super Admin
                        approves it.
                      </p>
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Amount (KES)
                        <Input
                          inputMode="decimal"
                          max={refundableBalance.toFixed(2)}
                          min="0.01"
                          name="amount"
                          required
                          step="0.01"
                          type="number"
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Refund method
                        <select
                          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                          defaultValue={order.paymentMethod}
                          name="method"
                        >
                          <option value="MPESA">M-Pesa</option>
                          <option value="CASH">Cash</option>
                        </select>
                      </label>
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Finance request reference
                        <Input maxLength={191} minLength={2} name="reference" required />
                      </label>
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Refund reason code
                        <select
                          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                          name="reasonCode"
                          required
                        >
                          {REFUND_REASON_CODES.map((code) => (
                            <option key={code} value={code}>
                              {code.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Reason
                        <textarea
                          className="min-h-16 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                          maxLength={5000}
                          minLength={3}
                          name="reason"
                          required
                        />
                      </label>
                    </AdminActionForm>
                  ) : null}
                  {order.status === "PAID" &&
                  refundableBalance.gt(0) &&
                  !canRequestRefund &&
                  !isRefundApprover ? (
                    <p className="text-xs leading-5 text-slate-600">
                      Refund requests require an L3 Operations Manager with
                      Orders and Refunds access.
                    </p>
                  ) : null}
                </div>
              </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <SmartPromptBanner
          description="Try another order status filter or return to the full tracked-order list."
          primaryAction={{ href: "/admin/orders", label: "Show all tracked orders" }}
          title="No orders match this view"
        />
      )}
    </div>
  );
}
