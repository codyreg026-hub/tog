import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  isExpectedMpesaAmount,
  processFailedMpesaPayment,
  processSuccessfulMpesaPayment,
} from "@/lib/mpesa-payment";
import { notifyPaymentConfirmed } from "@/lib/notifications";
import { productionConfigurationIssues } from "@/lib/production-config";
import { rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

const callbackValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);

const resultCodeSchema = z.union([
  z.number().int().min(0).max(9_999_999_999),
  z.string().regex(/^\d{1,10}$/).transform(Number),
]);

const paymentAmountSchema = z.union([
  z.number()
    .int()
    .min(1)
    .max(99_999_999)
    .transform((value) => value.toString()),
  z.string().regex(/^\d{1,8}(?:\.00?)?$/),
]);

const callbackSchema = z
  .object({
    Body: z
      .object({
        stkCallback: z
          .object({
            MerchantRequestID: z.string().trim().min(1).max(191),
            CheckoutRequestID: z
              .string()
              .min(1)
              .max(191)
              .regex(/^ws_[A-Za-z0-9._-]{3,180}$/),
            ResultCode: resultCodeSchema,
            ResultDesc: z.string().max(512),
            CallbackMetadata: z
              .object({
                Item: z
                  .array(
                    z
                      .object({
                        Name: z.string().min(1).max(64),
                        Value: callbackValueSchema.optional(),
                      })
                      .strict(),
                  )
                  .max(20)
                  .superRefine((items, context) => {
                    const names = new Set<string>();
                    items.forEach((item, index) => {
                      if (names.has(item.Name)) {
                        context.addIssue({
                          code: "custom",
                          path: [index, "Name"],
                          message: "Callback metadata names must be unique.",
                        });
                      }
                      names.add(item.Name);
                    });
                  }),
              })
              .strict()
              .optional(),
          })
          .strict(),
      })
      .strict(),
  })
  .strict();

function acknowledge(description: string) {
  return NextResponse.json({ ResultCode: 0, ResultDesc: description });
}

function matchesCallbackSecret(candidate: string | null, expected: string): boolean {
  if (candidate === null) {
    return false;
  }
  const candidateBytes = Buffer.from(candidate);
  const expectedBytes = Buffer.from(expected);
  return (
    candidateBytes.length === expectedBytes.length &&
    timingSafeEqual(candidateBytes, expectedBytes)
  );
}

function isAuthorizedCallback(request: Request, expectedSecret: string): boolean {
  const requestUrl = new URL(request.url);
  return (
    matchesCallbackSecret(
      request.headers.get("x-mpesa-callback-secret"),
      expectedSecret,
    ) ||
    matchesCallbackSecret(
      requestUrl.searchParams.get("callbackSecret"),
      expectedSecret,
    )
  );
}

function getCallbackValue(
  items: Array<{ Name: string; Value?: string | number | boolean | null }>,
  name: string,
): string | number | boolean | null | undefined {
  return items.find((item) => item.Name === name)?.Value;
}

function isDuplicateReceiptError(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }

  const target = error.meta?.target;
  return Array.isArray(target)
    ? target.some((field) => String(field).includes("mpesaReceiptNumber"))
    : typeof target === "string" && target.includes("mpesaReceiptNumber");
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    const configurationIssues = productionConfigurationIssues();
    if (configurationIssues.length > 0) {
      console.error("M-Pesa callback is disabled by invalid production configuration.", {
        issueCount: configurationIssues.length,
      });
      return NextResponse.json(
        { error: "M-Pesa callback verification is not configured correctly." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const limited = rateLimitResponse(request, "mpesa-callback", {
    limit: 300,
    windowMs: 10 * 60 * 1000,
  });
  if (limited) {
    return limited;
  }

  const callbackSecret = process.env.MPESA_CALLBACK_SECRET;
  if (!callbackSecret && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "M-Pesa callback verification is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (
    callbackSecret &&
    !isAuthorizedCallback(request, callbackSecret)
  ) {
    return NextResponse.json(
      { error: "Unauthorized M-Pesa callback." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 16_384) {
    return NextResponse.json(
      { error: "Callback payload is too large." },
      { status: 413 },
    );
  }

  let payload: unknown;
  try {
    const body = await request.text();
    if (Buffer.byteLength(body, "utf8") > 16_384) {
      return NextResponse.json(
        { error: "Callback payload is too large." },
        { status: 413 },
      );
    }
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json(
      { error: "Callback body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = callbackSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid M-Pesa callback payload." },
      { status: 400 },
    );
  }

  const callback = parsed.data.Body.stkCallback;
  const checkoutRequestId = callback.CheckoutRequestID;
  const isSandboxSimulation = checkoutRequestId.startsWith("ws_CO_SANDBOX_");
  if (isSandboxSimulation && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Sandbox simulation callbacks are disabled in production." },
      { status: 403 },
    );
  }

  try {
    const order = await prisma.order.findUnique({
      where: { mpesaCheckoutRequestId: checkoutRequestId },
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        customerEmail: true,
        customerPhone: true,
        status: true,
        total: true,
        items: {
          select: {
            itemType: true,
            productId: true,
            kitId: true,
            includedProductItemsJson: true,
            quantity: true,
          },
        },
      },
    });
    if (!order) {
      console.warn("Received an M-Pesa callback for an unknown checkout request.", {
        checkoutRequestId,
      });
      return acknowledge("Order not found");
    }
    if (order.status === "PAID" || order.status === "CANCELLED") {
      return acknowledge("Already processed");
    }
    if (order.status !== "PENDING_PAYMENT") {
      return acknowledge("Already processed");
    }

    if (callback.ResultCode !== 0) {
      const failedResult = await prisma.$transaction((tx) =>
        processFailedMpesaPayment(
          tx,
          order.id,
          checkoutRequestId,
          callback.ResultCode,
        ),
      );
      return acknowledge(
        failedResult === "PROCESSED"
          ? "Payment failed; order cancelled"
          : "Already processed",
      );
    }

    const metadataItems = callback.CallbackMetadata?.Item ?? [];
    const amountResult = paymentAmountSchema.safeParse(
      getCallbackValue(metadataItems, "Amount"),
    );
    if (!amountResult.success) {
      return NextResponse.json(
        { error: "Successful callback is missing a valid payment amount." },
        { status: 400 },
      );
    }
    const receiptResult = z
      .string()
      .regex(/^[A-Za-z0-9]{6,32}$/)
      .safeParse(getCallbackValue(metadataItems, "MpesaReceiptNumber"));
    if (!receiptResult.success) {
      return NextResponse.json(
        { error: "Successful callback is missing a valid M-Pesa receipt." },
        { status: 400 },
      );
    }
    const amount = new Prisma.Decimal(amountResult.data);
    if (!isExpectedMpesaAmount(amount, order.total)) {
      console.error("M-Pesa callback amount does not match the order total.", {
        orderId: order.id,
        checkoutRequestId,
      });
      return NextResponse.json(
        { error: "Payment amount does not match the order total." },
        { status: 409 },
      );
    }

    const receiptNumber = receiptResult.data;
    const transactionResult = await prisma.$transaction((tx) =>
      processSuccessfulMpesaPayment(
        tx,
        order,
        checkoutRequestId,
        receiptNumber,
        amount,
      ),
    );

    if (transactionResult === "DUPLICATE_RECEIPT") {
      return acknowledge("Receipt already processed");
    }
    if (transactionResult === "ALREADY_PROCESSED") {
      return acknowledge("Already processed");
    }

    await notifyPaymentConfirmed({
      name: order.customerName,
      email: order.customerEmail,
      phone: order.customerPhone,
      orderNumber: order.orderNumber,
      paymentMethod: "MPESA",
      amountKes: order.total.toFixed(2),
      paymentReference: receiptNumber,
    });

    return acknowledge("Payment processed");
  } catch (error: unknown) {
    if (isDuplicateReceiptError(error)) {
      return acknowledge("Receipt already processed");
    }
    console.error("Unable to process M-Pesa callback.", error);
    return NextResponse.json(
      { error: "Payment callback could not be processed; retry is safe." },
      { status: 500 },
    );
  }
}
