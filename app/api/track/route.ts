import { NextResponse } from "next/server";
import { z } from "zod";
import { kenyanPhoneSchema } from "@/lib/mpesa";
import { orderMilestones, publicOrderStatus } from "@/lib/order-tracking";
import { createOrderReceiptAccessToken } from "@/lib/order-receipt-access";
import { getOrderDocumentPresentation } from "@/lib/order-receipt-policy";
import { prisma } from "@/lib/prisma";
import { rateLimitResponse } from "@/lib/rate-limit";
import {
  publicSurveyResponse,
} from "@/lib/survey-tracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const lookupSchema = z
  .object({
    recordType: z.enum(["ORDER", "SURVEY"]),
    reference: z.string().trim().min(1).max(191),
    phone: kenyanPhoneSchema,
  })
  .strict();

function notFound() {
  return NextResponse.json(
    { error: "No matching order or survey was found. Check the reference and phone number." },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const limited = rateLimitResponse(request, "public-tracking", {
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (limited) {
    limited.headers.set("Cache-Control", "no-store");
    return limited;
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = lookupSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter a valid reference and Kenyan phone number." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    if (parsed.data.recordType === "ORDER") {
      const order = await prisma.order.findFirst({
        where: {
          deletedAt: null,
          customerPhone: parsed.data.phone,
          OR: [
            { id: parsed.data.reference },
            { orderNumber: parsed.data.reference },
          ],
        },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          receiptNumber: true,
          paymentMethod: true,
          createdAt: true,
          paidAt: true,
          mpesaReceiptNumber: true,
          cashReceiptReference: true,
        },
      });
      const status = order
        ? publicOrderStatus(order.status, order.paymentMethod)
        : null;
      if (!order || !status) {
        return notFound();
      }
      const documentPresentation = getOrderDocumentPresentation(
        order.status,
        order.receiptNumber,
        order.orderNumber,
      );

      return NextResponse.json(
        {
          type: "ORDER",
          reference: order.orderNumber,
          status,
          receiptAccessToken: documentPresentation
            ? createOrderReceiptAccessToken(order.id)
            : null,
          milestones: orderMilestones(
            order.status,
            order.paymentMethod,
            order.createdAt,
            order.paidAt,
          ),
          paymentReference: order.mpesaReceiptNumber ?? order.cashReceiptReference,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const survey = await prisma.siteSurveyBooking.findFirst({
      where: {
        bookingReference: parsed.data.reference,
        customerPhone: parsed.data.phone,
      },
      select: {
        bookingReference: true,
        status: true,
        county: true,
        townOrEstate: true,
        preferredDate: true,
        coordinateSource: true,
        assignedTechnicianId: true,
        createdAt: true,
        updatedAt: true,
        customerCompletionSummary: true,
        warrantyStatus: true,
      },
    });
    const publicResponse = survey ? publicSurveyResponse(survey) : null;
    if (!publicResponse) {
      return notFound();
    }

    return NextResponse.json(
      publicResponse,
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    console.error("Public order or survey lookup failed.", error);
    return NextResponse.json(
      { error: "Tracking is temporarily unavailable. Please try again shortly." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
