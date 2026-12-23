import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  createPrivacyConsentFields,
  privacyAcknowledgementSchema,
} from "@/lib/customer-privacy";
import { kenyaCountySchema } from "@/lib/kenya-counties";
import {
  initiateMpesaStkPush,
  kenyanPhoneSchema,
  type StkPushResult,
} from "@/lib/mpesa";
import { prisma } from "@/lib/prisma";
import { rateLimitResponse } from "@/lib/rate-limit";
import { notifyOrderCreated } from "@/lib/notifications";
import {
  calculateTaxBreakdown,
  centsToDecimalKes,
  decimalKesToCents,
  type TaxLineInput,
} from "@/lib/tax";

export const runtime = "nodejs";

const checkoutSchema = z
  .object({
    customerName: z.string().trim().min(2).max(191),
    customerEmail: z.string().trim().email().max(191).transform((email) => email.toLowerCase()),
    customerPhone: kenyanPhoneSchema,
    deliveryAddress: z.string().trim().min(3).max(2000),
    deliveryCounty: kenyaCountySchema,
    paymentMethod: z.enum(["MPESA", "CASH"]),
    privacyConsent: privacyAcknowledgementSchema,
    items: z
      .array(
        z
          .object({
            itemType: z.enum(["PRODUCT", "KIT"]),
            id: z.string().trim().min(1).max(191),
            quantity: z.number().int().min(1).max(99),
          })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict();

type CheckoutLine = {
  itemType: "PRODUCT" | "KIT";
  id: string;
  quantity: number;
};

class CheckoutError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

function makeOrderNumber(): string {
  return `ORD-${Date.now().toString(36).toUpperCase()}-${randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;
}

function coalesceLines(lines: CheckoutLine[]): CheckoutLine[] {
  const quantities = new Map<string, CheckoutLine>();
  for (const line of lines) {
    const key = `${line.itemType}:${line.id}`;
    const existing = quantities.get(key);
    const quantity = (existing?.quantity ?? 0) + line.quantity;
    if (quantity > 99) {
      throw new CheckoutError("Each cart item is limited to 99 units.", 400);
    }
    quantities.set(key, { ...line, quantity });
  }
  return [...quantities.values()];
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = checkoutSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid checkout details." },
      { status: 400 },
    );
  }

  const checkoutLimit =
    parsed.data.paymentMethod === "MPESA"
      ? {
          scope: "mpesa-stkpush",
          limit: 5,
          windowMs: 15 * 60 * 1000,
        }
      : {
          scope: "cash-checkout",
          limit: 10,
          windowMs: 15 * 60 * 1000,
        };
  const limited = rateLimitResponse(request, checkoutLimit.scope, checkoutLimit);
  if (limited) {
    return limited;
  }

  try {
    const session = await auth.api.getSession({ headers: await headers() });
    let customerId: string | null = null;
    if (session) {
      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, isActive: true },
      });
      if (!user || !user.isActive) {
        return NextResponse.json(
          { error: "This account is inactive and cannot place an order." },
          { status: 403 },
        );
      }
      customerId = user.id;
    }

    const lines = coalesceLines(parsed.data.items);
    const checkoutToken = randomBytes(32).toString("hex");
    const checkoutTokenHash = createHash("sha256")
      .update(checkoutToken)
      .digest("hex");
    const orderNumber = makeOrderNumber();

    const order = await prisma.$transaction(async (tx) => {
      const productLines = lines.filter((line) => line.itemType === "PRODUCT");
      const kitLines = lines.filter((line) => line.itemType === "KIT");
      const kits = kitLines.length
        ? await tx.solarKit.findMany({
            where: {
              id: { in: kitLines.map((line) => line.id) },
              deletedAt: null,
            },
            include: { items: { select: { productId: true, quantity: true } } },
          })
        : [];
      const taxSettings = await tx.siteSettings.findUnique({
        where: { id: "default" },
        select: {
          vatEnabled: true,
          vatPricingMode: true,
          pricesIncludeVat: true,
          standardVatRateBps: true,
        },
      });
      const vatEnabled = taxSettings?.vatEnabled ?? false;
      const vatPricingMode = taxSettings?.vatPricingMode ?? "UNCONFIGURED";
      const pricesIncludeVat = taxSettings?.pricesIncludeVat ?? true;
      const standardVatRateBps = taxSettings?.standardVatRateBps ?? 1600;
      const kitsById = new Map(kits.map((kit) => [kit.id, kit]));
      for (const line of kitLines) {
        const kit = kitsById.get(line.id);
        if (!kit) {
          throw new CheckoutError("A selected solar kit is no longer available.", 409);
        }
        if (kit.items.length === 0) {
          throw new CheckoutError("A selected solar kit has no active components.", 409);
        }
      }

      const productIds = new Set(productLines.map((line) => line.id));
      for (const kit of kits) {
        for (const item of kit.items) {
          productIds.add(item.productId);
        }
      }
      const products = productIds.size
        ? await tx.product.findMany({
            where: { id: { in: [...productIds] } },
            select: {
              id: true,
              name: true,
              price: true,
              taxCategory: true,
              stockCount: true,
              deletedAt: true,
            },
          })
        : [];
      const productsById = new Map(products.map((product) => [product.id, product]));
      const requiredStock = new Map<string, number>();
      const orderItems: Prisma.OrderItemCreateWithoutOrderInput[] = [];
      const taxLines: TaxLineInput[] = [];

      for (const line of productLines) {
        const product = productsById.get(line.id);
        if (!product || product.deletedAt) {
          throw new CheckoutError("A selected product is no longer available.", 409);
        }
        requiredStock.set(
          product.id,
          (requiredStock.get(product.id) ?? 0) + line.quantity,
        );
        taxLines.push({
          amountCents: decimalKesToCents(
            product.price.mul(line.quantity).toFixed(2),
          ),
          taxCategory: product.taxCategory,
        });
        orderItems.push({
          itemType: "PRODUCT",
          quantity: line.quantity,
          unitPrice: product.price,
          taxCategory: product.taxCategory,
          product: { connect: { id: product.id } },
        });
      }

      for (const line of kitLines) {
        const kit = kitsById.get(line.id);
        if (!kit) {
          throw new CheckoutError("A selected solar kit is no longer available.", 409);
        }
        const includedProducts = kit.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        }));
        for (const item of includedProducts) {
          const product = productsById.get(item.productId);
          if (!product || product.deletedAt) {
            throw new CheckoutError(
              "A component in a selected solar kit is no longer available.",
              409,
            );
          }
          requiredStock.set(
            item.productId,
            (requiredStock.get(item.productId) ?? 0) +
              item.quantity * line.quantity,
          );
        }
        taxLines.push({
          amountCents: decimalKesToCents(kit.price.mul(line.quantity).toFixed(2)),
          taxCategory: kit.taxCategory,
        });
        orderItems.push({
          itemType: "KIT",
          quantity: line.quantity,
          unitPrice: kit.price,
          taxCategory: kit.taxCategory,
          kit: { connect: { id: kit.id } },
          includedProductItemsJson: JSON.stringify(includedProducts),
        });
      }

      for (const [productId, quantity] of requiredStock) {
        const product = productsById.get(productId);
        if (!product || product.deletedAt) {
          throw new CheckoutError(
            "A product required by this order is no longer available.",
            409,
          );
        }
        if (product.stockCount < quantity) {
          throw new CheckoutError(
            `Insufficient stock for ${product.name}; only ${product.stockCount} available.`,
            409,
          );
        }
      }
      const taxBreakdown = calculateTaxBreakdown(
        taxLines,
        vatEnabled,
        vatPricingMode,
        standardVatRateBps,
      );
      const subtotal = new Prisma.Decimal(
        centsToDecimalKes(taxBreakdown.subtotalCents),
      );
      const taxAmount = new Prisma.Decimal(
        centsToDecimalKes(taxBreakdown.taxAmountCents),
      );
      const total = new Prisma.Decimal(
        centsToDecimalKes(taxBreakdown.totalCents),
      );
      const orderItemsWithTax = orderItems.map((item, index) => ({
        ...item,
        taxAmount: new Prisma.Decimal(
          centsToDecimalKes(taxBreakdown.lineTaxCents[index]),
        ),
      }));
      if (parsed.data.paymentMethod === "MPESA" && !total.isInteger()) {
        throw new CheckoutError(
          "M-Pesa STK Push requires a whole-KES order total. Please contact sales for assistance.",
          400,
        );
      }

      return tx.order.create({
        data: {
          orderNumber,
          customerId,
          customerName: parsed.data.customerName,
          customerEmail: parsed.data.customerEmail,
          customerPhone: parsed.data.customerPhone,
          deliveryAddress: parsed.data.deliveryAddress,
          deliveryCounty: parsed.data.deliveryCounty,
          ...createPrivacyConsentFields(),
          status:
            parsed.data.paymentMethod === "CASH"
              ? "PENDING_CASH"
              : "PENDING_PAYMENT",
          paymentMethod: parsed.data.paymentMethod,
          subtotalKes: subtotal,
          vatAmountKes: taxAmount,
          taxSummaryJson: JSON.stringify(taxBreakdown),
          vatEnabled,
          vatPricingMode,
          pricesIncludeVat,
          standardVatRateBps,
          total,
          checkoutTokenHash,
          items: { create: orderItemsWithTax },
        },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          total: true,
          subtotalKes: true,
          vatAmountKes: true,
          vatEnabled: true,
          vatPricingMode: true,
          standardVatRateBps: true,
          items: {
            select: {
              itemType: true,
              quantity: true,
              unitPrice: true,
              product: { select: { name: true } },
              kit: { select: { name: true } },
            },
          },
        },
      });
    });

    if (parsed.data.paymentMethod === "CASH") {
      await notifyOrderCreated({
        name: parsed.data.customerName,
        email: parsed.data.customerEmail,
        phone: parsed.data.customerPhone,
        orderNumber: order.orderNumber,
        paymentMethod: "CASH",
        totalKes: order.total.toFixed(2),
        items: order.items.map((item) => ({
          name:
            item.itemType === "KIT"
              ? item.kit?.name ?? "Solar kit"
              : item.product?.name ?? "Solar equipment",
          quantity: item.quantity,
          unitPriceKes: item.unitPrice.toFixed(2),
          lineTotalKes: item.unitPrice.mul(item.quantity).toFixed(2),
        })),
      });
      return NextResponse.json({
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        subtotalKes: Number(order.subtotalKes),
        taxAmountKes: Number(order.vatAmountKes),
        vatEnabled: order.vatEnabled,
        vatPricingMode: order.vatPricingMode,
        standardVatRateBps: order.standardVatRateBps,
        totalKes: Number(order.total),
        checkoutToken,
      });
    }

    let stkPush: StkPushResult;
    try {
      stkPush = await initiateMpesaStkPush({
        phone: parsed.data.customerPhone,
        amountKes: Number(order.total),
        accountReference: order.orderNumber.replace(/[^A-Za-z0-9.-]/g, "").slice(0, 12),
        transactionDesc: "Solar order",
      });
    } catch (error: unknown) {
      const cancelled = await prisma.order.updateMany({
        where: { id: order.id, status: "PENDING_PAYMENT" },
        data: { status: "CANCELLED" },
      });
      if (cancelled.count !== 1) {
        console.error("Could not cancel an order after STK initiation failed.", {
          orderId: order.id,
          error,
        });
      }
      throw error;
    }

    await prisma.order.update({
      where: { id: order.id },
      data: { mpesaCheckoutRequestId: stkPush.checkoutRequestId },
    });

    await notifyOrderCreated({
      name: parsed.data.customerName,
      email: parsed.data.customerEmail,
      phone: parsed.data.customerPhone,
      orderNumber: order.orderNumber,
      paymentMethod: "MPESA",
      totalKes: order.total.toFixed(2),
      items: order.items.map((item) => ({
        name:
          item.itemType === "KIT"
            ? item.kit?.name ?? "Solar kit"
            : item.product?.name ?? "Solar equipment",
        quantity: item.quantity,
        unitPriceKes: item.unitPrice.toFixed(2),
        lineTotalKes: item.unitPrice.mul(item.quantity).toFixed(2),
      })),
    });

    return NextResponse.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      subtotalKes: Number(order.subtotalKes),
      taxAmountKes: Number(order.vatAmountKes),
      vatEnabled: order.vatEnabled,
      vatPricingMode: order.vatPricingMode,
      standardVatRateBps: order.standardVatRateBps,
      totalKes: Number(order.total),
      checkoutToken,
      customerMessage: stkPush.customerMessage,
      simulated: stkPush.simulated,
      ...(stkPush.simulated
        ? {
            mpesaCheckoutRequestId: stkPush.checkoutRequestId,
            merchantRequestId: stkPush.merchantRequestId,
          }
        : {}),
    });
  } catch (error: unknown) {
    if (error instanceof CheckoutError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Unable to create checkout order.", error);
    return NextResponse.json(
      { error: "Checkout could not be completed. Please try again or contact sales." },
      { status: 500 },
    );
  }
}
