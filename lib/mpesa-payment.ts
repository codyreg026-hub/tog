import { Prisma } from "@prisma/client";
import {
  decrementOrderStock,
  type StockOrderItem,
  type StockTransaction,
} from "@/lib/order-stock";
import { createReceiptNumber } from "@/lib/receipt-number";

export type MpesaPaymentTransaction = StockTransaction & {
  order: {
    findUnique(args: {
      where: { mpesaReceiptNumber: string };
      select: { id: true };
    }): Promise<{ id: string } | null>;
    updateMany(args: {
      where: {
        id: string;
        status: "PENDING_PAYMENT";
        mpesaCheckoutRequestId: string;
      };
      data: {
        status: "PAID" | "CANCELLED";
        mpesaReceiptNumber?: string;
        receiptNumber?: string;
        paidAt?: Date;
      };
    }): Promise<{ count: number }>;
  };
  orderPaymentEvent: {
    create(args: {
      data: {
        orderId: string;
        checkoutRequestId: string;
        outcome: "MPESA_PAYMENT_CONFIRMED" | "MPESA_PAYMENT_FAILED";
        resultCode: string;
        amount?: Prisma.Decimal;
        mpesaReceiptNumber?: string;
      };
    }): Promise<unknown>;
  };
};

export type PendingMpesaOrder = {
  id: string;
  orderNumber: string;
  items: readonly StockOrderItem[];
};

export type MpesaPaymentResult =
  | "DUPLICATE_RECEIPT"
  | "ALREADY_PROCESSED"
  | "PROCESSED";

export function isExpectedMpesaAmount(
  received: Prisma.Decimal,
  expected: Prisma.Decimal,
): boolean {
  return received.equals(expected);
}

export async function processSuccessfulMpesaPayment(
  tx: MpesaPaymentTransaction,
  order: PendingMpesaOrder,
  checkoutRequestId: string,
  receiptNumber: string,
  amount: Prisma.Decimal,
): Promise<MpesaPaymentResult> {
  const existingReceipt = await tx.order.findUnique({
    where: { mpesaReceiptNumber: receiptNumber },
    select: { id: true },
  });
  if (existingReceipt) {
    return "DUPLICATE_RECEIPT";
  }

  const paidAt = new Date();
  const claimed = await tx.order.updateMany({
    where: {
      id: order.id,
      status: "PENDING_PAYMENT",
      mpesaCheckoutRequestId: checkoutRequestId,
    },
    data: {
      status: "PAID",
      mpesaReceiptNumber: receiptNumber,
      receiptNumber: createReceiptNumber(order.orderNumber, paidAt),
      paidAt,
    },
  });
  if (claimed.count !== 1) {
    return "ALREADY_PROCESSED";
  }

  await decrementOrderStock(tx, order.items);
  await tx.orderPaymentEvent.create({
    data: {
      orderId: order.id,
      checkoutRequestId,
      outcome: "MPESA_PAYMENT_CONFIRMED",
      resultCode: "0",
      amount,
      mpesaReceiptNumber: receiptNumber,
    },
  });
  return "PROCESSED";
}

export async function processFailedMpesaPayment(
  tx: MpesaPaymentTransaction,
  orderId: string,
  checkoutRequestId: string,
  resultCode: number,
): Promise<"PROCESSED" | "ALREADY_PROCESSED"> {
  const claimed = await tx.order.updateMany({
    where: {
      id: orderId,
      status: "PENDING_PAYMENT",
      mpesaCheckoutRequestId: checkoutRequestId,
    },
    data: { status: "CANCELLED" },
  });
  if (claimed.count !== 1) {
    return "ALREADY_PROCESSED";
  }

  await tx.orderPaymentEvent.create({
    data: {
      orderId,
      checkoutRequestId,
      outcome: "MPESA_PAYMENT_FAILED",
      resultCode: String(resultCode),
    },
  });
  return "PROCESSED";
}
