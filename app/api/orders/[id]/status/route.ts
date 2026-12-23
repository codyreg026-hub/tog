import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

const checkoutTokenSchema = z.string().regex(/^[a-f0-9]{64}$/i);

function publicStatus(status: string, paymentMethod: "MPESA" | "CASH") {
  if (
    status === "PAID" ||
    status === "DISPATCHED" ||
    status === "DELIVERED" ||
    status === "PROCESSING" ||
    status === "COMPLETED"
  ) {
    return "PAID" as const;
  }
  if (status === "CANCELLED") {
    return "CANCELLED" as const;
  }
  if (status === "PENDING_CASH") {
    return "PENDING_CASH" as const;
  }
  return paymentMethod === "CASH" ? "PENDING_CASH" : "PENDING_PAYMENT";
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const limited = rateLimitResponse(request, "checkout-status-poll", {
    limit: 360,
    windowMs: 15 * 60 * 1000,
  });
  if (limited) {
    return limited;
  }

  const { id } = await params;
  const authorization = request.headers.get("authorization") ?? "";
  const tokenResult = checkoutTokenSchema.safeParse(
    authorization.startsWith("Bearer ") ? authorization.slice(7) : "",
  );
  if (!tokenResult.success) {
    return NextResponse.json({ error: "Invalid checkout access token." }, { status: 401 });
  }

  const order = await prisma.order.findUnique({
    where: { id },
    select: {
      status: true,
      paymentMethod: true,
      mpesaReceiptNumber: true,
      checkoutTokenHash: true,
    },
  });
  if (!order?.checkoutTokenHash) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const suppliedHash = createHash("sha256")
    .update(tokenResult.data)
    .digest();
  const storedHash = Buffer.from(order.checkoutTokenHash, "hex");
  if (
    storedHash.length !== suppliedHash.length ||
    !timingSafeEqual(storedHash, suppliedHash)
  ) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  return NextResponse.json({
    status: publicStatus(order.status, order.paymentMethod),
    receiptReference: order.mpesaReceiptNumber,
  });
}
