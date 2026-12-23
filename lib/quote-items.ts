import { z } from "zod";
import { TAX_CATEGORIES, type TaxCategory } from "@/lib/tax";

const quantitySchema = z.number().int().min(1).max(99);
const moneySchema = z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/);

export function calculateSuggestedInstallationFeeCents(
  productSubtotalCents: number,
): number {
  if (!Number.isSafeInteger(productSubtotalCents) || productSubtotalCents < 0) {
    throw new RangeError("Product subtotal must be a non-negative safe integer.");
  }
  return Math.round(productSubtotalCents / 10);
}

export const quoteLineInputSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("PRODUCT"),
      sku: z.string().trim().min(1).max(191),
      quantity: quantitySchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("SERVICE"),
      description: z.string().trim().min(2).max(191),
      quantity: quantitySchema,
      unitPrice: moneySchema,
      taxCategory: z.enum(TAX_CATEGORIES).default("STANDARD_16"),
    })
    .strict(),
]);

export const quoteLinesInputSchema = z.array(quoteLineInputSchema).max(50);
export type QuoteLineInput = z.infer<typeof quoteLineInputSchema>;

const storedQuoteLineSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("PRODUCT"),
      productId: z.string().min(1).max(191),
      sku: z.string().min(1).max(191),
      description: z.string().min(1).max(191),
      quantity: quantitySchema,
      unitPrice: moneySchema,
      taxCategory: z.enum(TAX_CATEGORIES).optional(),
      taxAmount: moneySchema.optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("SERVICE"),
      description: z.string().min(2).max(191),
      quantity: quantitySchema,
      unitPrice: moneySchema,
      taxCategory: z.enum(TAX_CATEGORIES).optional(),
      taxAmount: moneySchema.optional(),
    })
    .strict(),
]);

export type StoredQuoteLine = z.infer<typeof storedQuoteLineSchema>;
export type QuoteTaxCategory = TaxCategory;

export function getRequiredQuoteProductQuantities(
  lines: readonly StoredQuoteLine[],
): Map<string, number> {
  const required = new Map<string, number>();
  for (const line of lines) {
    if (line.type === "PRODUCT") {
      required.set(
        line.productId,
        (required.get(line.productId) ?? 0) + line.quantity,
      );
    }
  }
  return required;
}

export function hasSufficientQuoteStock(
  required: ReadonlyMap<string, number>,
  available: ReadonlyMap<string, number>,
): boolean {
  for (const [productId, quantity] of required) {
    if ((available.get(productId) ?? 0) < quantity) {
      return false;
    }
  }
  return true;
}

export function parseStoredQuoteItems(value: string): StoredQuoteLine[] {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(value);
  } catch {
    throw new Error("Stored quote items are not valid JSON.");
  }
  const parsed = z.array(storedQuoteLineSchema).max(50).safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error("Stored quote items do not match the quote format.");
  }
  return parsed.data;
}

export function parseQuoteLineInputs(value: string): QuoteLineInput[] {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(value);
  } catch {
    throw new Error("Quote items must be valid JSON.");
  }
  const parsed = quoteLinesInputSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "Quote items are not valid.",
    );
  }
  return parsed.data;
}
