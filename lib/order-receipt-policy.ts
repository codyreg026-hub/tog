export const UNPAID_PROFORMA_NOTICE =
  "This proforma invoice is not proof of payment. An official Payment Receipt is issued only after payment confirmation.";

export type OrderDocumentPresentation =
  | {
      kind: "PAYMENT_RECEIPT";
      documentTitle: "Payment Receipt";
      linkLabel: "View payment receipt";
      receiptNumber: string;
      badgeLabel: null;
      notice: null;
    }
  | {
      kind: "PROFORMA";
      documentTitle: "Unpaid Proforma Invoice";
      linkLabel: "View proforma invoice";
      receiptNumber: null;
      badgeLabel: "UNPAID / PROFORMA";
      notice: typeof UNPAID_PROFORMA_NOTICE;
    };

const PAID_ORDER_STATUSES = new Set([
  "PAID",
  "DISPATCHED",
  "DELIVERED",
  "PROCESSING",
  "COMPLETED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
]);
const UNPAID_ORDER_STATUSES = new Set([
  "PENDING",
  "PENDING_PAYMENT",
  "PENDING_CASH",
]);

function isPersistedReceiptNumber(
  receiptNumber: string | null | undefined,
  orderNumber: string,
): receiptNumber is string {
  return Boolean(
    receiptNumber &&
      /^RCP-\d{4}-/.test(receiptNumber) &&
      receiptNumber.slice(9) === orderNumber,
  );
}

export function getOrderDocumentPresentation(
  status: string,
  receiptNumber: string | null | undefined,
  orderNumber: string,
): OrderDocumentPresentation | null {
  if (PAID_ORDER_STATUSES.has(status)) {
    if (!isPersistedReceiptNumber(receiptNumber, orderNumber)) {
      return null;
    }
    return {
      kind: "PAYMENT_RECEIPT",
      documentTitle: "Payment Receipt",
      linkLabel: "View payment receipt",
      receiptNumber,
      badgeLabel: null,
      notice: null,
    };
  }
  if (UNPAID_ORDER_STATUSES.has(status)) {
    return {
      kind: "PROFORMA",
      documentTitle: "Unpaid Proforma Invoice",
      linkLabel: "View proforma invoice",
      receiptNumber: null,
      badgeLabel: "UNPAID / PROFORMA",
      notice: UNPAID_PROFORMA_NOTICE,
    };
  }
  return null;
}
