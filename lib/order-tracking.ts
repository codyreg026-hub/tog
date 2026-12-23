export type PublicOrderStatus =
  | "PENDING_PAYMENT"
  | "PENDING_CASH"
  | "PAID"
  | "DISPATCHED"
  | "DELIVERED"
  | "CANCELLED";

export type PublicOrderMilestone = {
  label: string;
  state: "COMPLETE" | "CURRENT" | "UPCOMING";
  date: string | null;
};

export function publicOrderStatus(
  status: string,
  paymentMethod: "MPESA" | "CASH",
): PublicOrderStatus | null {
  switch (status) {
    case "PENDING_PAYMENT":
      return "PENDING_PAYMENT";
    case "PENDING_CASH":
      return "PENDING_CASH";
    case "PAID":
      return "PAID";
    case "DISPATCHED":
      return "DISPATCHED";
    case "DELIVERED":
    case "COMPLETED":
      return "DELIVERED";
    case "CANCELLED":
      return "CANCELLED";
    case "PROCESSING":
      return "PAID";
    case "PENDING":
      return paymentMethod === "CASH" ? "PENDING_CASH" : "PENDING_PAYMENT";
    default:
      return null;
  }
}

export function orderMilestones(
  status: string,
  paymentMethod: "MPESA" | "CASH",
  createdAt: Date,
  paidAt: Date | null,
): PublicOrderMilestone[] {
  const isPaid = [
    "PAID",
    "DISPATCHED",
    "DELIVERED",
    "PROCESSING",
    "COMPLETED",
  ].includes(status);
  const isDispatched = ["DISPATCHED", "DELIVERED", "COMPLETED"].includes(status);
  const isCompleted = ["DELIVERED", "COMPLETED"].includes(status);
  const cancelled = status === "CANCELLED";

  return [
    { label: "Order placed", state: "COMPLETE", date: createdAt.toISOString() },
    {
      label: cancelled
        ? "Payment cancelled"
        : isPaid
          ? "Payment confirmed"
          : paymentMethod === "CASH"
            ? "Cash payment pending"
            : "M-Pesa payment pending",
      state: cancelled ? "CURRENT" : isPaid ? "COMPLETE" : "CURRENT",
      date: paidAt?.toISOString() ?? null,
    },
    {
      label: "Installation / delivery in progress",
      state: isDispatched ? "COMPLETE" : isPaid ? "CURRENT" : "UPCOMING",
      date: null,
    },
    {
      label: "Completed",
      state: isCompleted ? "COMPLETE" : isDispatched ? "CURRENT" : "UPCOMING",
      date: null,
    },
  ];
}
