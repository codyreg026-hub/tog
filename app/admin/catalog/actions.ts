"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import type { AdminActionState } from "@/app/admin/actions";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireAdminCapability, RoleAuthorizationError } from "@/lib/rbac";
import { TAX_CATEGORIES } from "@/lib/tax";

const idSchema = z.string().trim().min(1).max(191);
const priceSchema = z
  .string()
  .trim()
  .regex(/^\d{1,8}(?:\.\d{1,2})?$/, "Enter a valid KES amount with up to 2 decimals.")
  .refine((value) => new Prisma.Decimal(value).gt(0), "Price must be greater than zero.");
const stockSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Stock must be a whole number.")
  .transform(Number)
  .pipe(z.number().int().min(0).max(2_147_483_647));

class CatalogActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogActionError";
  }
}

function value(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function actionError(error: unknown): AdminActionState {
  if (error instanceof CatalogActionError || error instanceof RoleAuthorizationError) {
    return { error: error.message, success: null };
  }
  console.error("Catalog action failed.", error);
  return {
    error: "The catalog change could not be saved. Check unique SKU/slug values and try again.",
    success: null,
  };
}

function revalidateCatalog(): void {
  revalidatePath("/admin/catalog");
  revalidatePath("/shop");
  revalidatePath("/kits");
  revalidatePath("/");
}

function isJsonChild(value: unknown): value is Prisma.InputJsonValue | null {
  return value === null || isJsonValue(value);
}

function isJsonValue(value: unknown): value is Prisma.InputJsonValue {
  if (
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.every(isJsonChild);
  }
  if (typeof value === "object" && value !== null) {
    return Object.values(value).every(isJsonChild);
  }
  return false;
}

function parseSpecifications(
  input: string,
): { data: Prisma.InputJsonObject | typeof Prisma.DbNull; error?: never } | { error: string; data?: never } {
  if (!input.trim()) {
    return { data: Prisma.DbNull };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    return { error: "Specifications must be valid JSON." };
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed) ||
    !isJsonValue(parsed)
  ) {
    return { error: "Specifications must be a JSON object." };
  }
  return { data: parsed as Prisma.InputJsonObject };
}

function decimalPrice(value: string): Prisma.Decimal {
  return new Prisma.Decimal(value).toDecimalPlaces(2);
}

export async function createProductAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("catalog");
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(191),
      slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(191),
      sku: z.string().trim().min(2).max(191).regex(/^[A-Za-z0-9._-]+$/),
      category: z.string().trim().min(2).max(191),
      taxCategory: z.enum(TAX_CATEGORIES).default("STANDARD_16"),
      price: priceSchema,
      stockCount: stockSchema,
      description: z.string().trim().min(5).max(20_000),
      specifications: z.string().max(12_000),
      datasheetUrl: z
        .string()
        .trim()
        .max(2000)
        .refine(
          (url) => url === "" || /^https?:\/\/\S+$/i.test(url),
          "Datasheet URL must use HTTP or HTTPS.",
        ),
    })
    .safeParse({
      name: value(formData, "name"),
      slug: value(formData, "slug"),
      sku: value(formData, "sku"),
      category: value(formData, "category"),
      taxCategory: value(formData, "taxCategory") || "STANDARD_16",
      price: value(formData, "price"),
      stockCount: value(formData, "stockCount"),
      description: value(formData, "description"),
      specifications: value(formData, "specifications"),
      datasheetUrl: value(formData, "datasheetUrl"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid product details.", success: null };
  }
  const specifications = parseSpecifications(parsed.data.specifications);
  if (specifications.error) {
    return { error: specifications.error, success: null };
  }
  const price = decimalPrice(parsed.data.price);
  if (price.gt("99999999.99")) {
    return { error: "Price exceeds the supported KES range.", success: null };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          ...parsed.data,
          specifications: specifications.data,
          datasheetUrl: parsed.data.datasheetUrl || null,
          price,
        },
        select: { id: true },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "product.created",
        targetEntity: "Product",
        targetId: product.id,
        metadata: {
          name: parsed.data.name,
          sku: parsed.data.sku,
          slug: parsed.data.slug,
          category: parsed.data.category,
          taxCategory: parsed.data.taxCategory,
          priceKes: price.toFixed(2),
          stockCount: parsed.data.stockCount,
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateCatalog();
  return { error: null, success: "Product added to the catalog." };
}

export async function adjustProductStockAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("catalog");
  const parsed = z
    .object({
      productId: idSchema,
      mode: z.enum(["INCREMENT", "DECREMENT", "SET"]),
      exactCount: stockSchema,
    })
    .safeParse({
      productId: value(formData, "productId"),
      mode: value(formData, "mode"),
      exactCount: value(formData, "exactCount") || "0",
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid stock adjustment.", success: null };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: parsed.data.productId, deletedAt: null },
        select: { id: true, stockCount: true, sku: true },
      });
      if (!product) {
        throw new CatalogActionError("Active product not found.");
      }
      const nextCount =
        parsed.data.mode === "INCREMENT"
          ? product.stockCount + 1
          : parsed.data.mode === "DECREMENT"
            ? product.stockCount - 1
            : parsed.data.exactCount;
      if (nextCount < 0) {
        throw new CatalogActionError("Stock cannot be less than zero.");
      }
      if (nextCount > 2_147_483_647) {
        throw new CatalogActionError("Stock exceeds the maximum supported count.");
      }
      const changed = await tx.product.updateMany({
        where: {
          id: product.id,
          deletedAt: null,
          stockCount: product.stockCount,
        },
        data: { stockCount: nextCount },
      });
      if (changed.count !== 1) {
        throw new CatalogActionError("Stock changed concurrently; refresh and try again.");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "product.stock_adjusted",
        targetEntity: "Product",
        targetId: product.id,
        metadata: {
          sku: product.sku,
          previousStockCount: product.stockCount,
          nextStockCount: nextCount,
          adjustment: parsed.data.mode,
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateCatalog();
  return { error: null, success: "Stock count updated." };
}

export async function updateCatalogPriceAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("catalog");
  const parsed = z
    .object({
      itemType: z.enum(["PRODUCT", "KIT"]),
      itemId: idSchema,
      price: priceSchema,
    })
    .safeParse({
      itemType: value(formData, "itemType"),
      itemId: value(formData, "itemId"),
      price: value(formData, "price"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid price.", success: null };
  }
  const price = decimalPrice(parsed.data.price);
  if (price.gt("99999999.99")) {
    return { error: "Price exceeds the supported KES range.", success: null };
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (parsed.data.itemType === "PRODUCT") {
        const product = await tx.product.findFirst({
          where: { id: parsed.data.itemId, deletedAt: null },
          select: { id: true, price: true, sku: true },
        });
        if (!product) {
          throw new CatalogActionError("Active product not found.");
        }
        await tx.product.update({
          where: { id: product.id },
          data: { price },
        });
        await writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "product.price_updated",
          targetEntity: "Product",
          targetId: product.id,
          metadata: {
            sku: product.sku,
            previousPriceKes: product.price.toString(),
            nextPriceKes: price.toFixed(2),
          },
        });
      } else {
        const kit = await tx.solarKit.findFirst({
          where: { id: parsed.data.itemId, deletedAt: null },
          select: { id: true, price: true, name: true },
        });
        if (!kit) {
          throw new CatalogActionError("Active solar kit not found.");
        }
        await tx.solarKit.update({
          where: { id: kit.id },
          data: { price },
        });
        await writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "solar_kit.price_updated",
          targetEntity: "SolarKit",
          targetId: kit.id,
          metadata: {
            name: kit.name,
            previousPriceKes: kit.price.toString(),
            nextPriceKes: price.toFixed(2),
          },
        });
      }
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateCatalog();
  return { error: null, success: "Catalog price updated." };
}

export async function updateCatalogTaxCategoryAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("catalog");
  const parsed = z
    .object({
      itemType: z.enum(["PRODUCT", "KIT"]),
      itemId: idSchema,
      taxCategory: z.enum(TAX_CATEGORIES),
    })
    .safeParse({
      itemType: value(formData, "itemType"),
      itemId: value(formData, "itemId"),
      taxCategory: value(formData, "taxCategory"),
    });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Choose a valid tax category.",
      success: null,
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (parsed.data.itemType === "PRODUCT") {
        const product = await tx.product.findFirst({
          where: { id: parsed.data.itemId, deletedAt: null },
          select: { id: true, sku: true, taxCategory: true },
        });
        if (!product) {
          throw new CatalogActionError("Active product not found.");
        }
        await tx.product.update({
          where: { id: product.id },
          data: { taxCategory: parsed.data.taxCategory },
        });
        await writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "product.tax_category_updated",
          targetEntity: "Product",
          targetId: product.id,
          metadata: {
            sku: product.sku,
            previousTaxCategory: product.taxCategory,
            nextTaxCategory: parsed.data.taxCategory,
          },
        });
      } else {
        const kit = await tx.solarKit.findFirst({
          where: { id: parsed.data.itemId, deletedAt: null },
          select: { id: true, name: true, taxCategory: true },
        });
        if (!kit) {
          throw new CatalogActionError("Active solar kit not found.");
        }
        await tx.solarKit.update({
          where: { id: kit.id },
          data: { taxCategory: parsed.data.taxCategory },
        });
        await writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "solar_kit.tax_category_updated",
          targetEntity: "SolarKit",
          targetId: kit.id,
          metadata: {
            name: kit.name,
            previousTaxCategory: kit.taxCategory,
            nextTaxCategory: parsed.data.taxCategory,
          },
        });
      }
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateCatalog();
  return { error: null, success: "Catalog tax category updated." };
}

export async function softDeleteProductAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("catalog");
  const parsed = idSchema.safeParse(value(formData, "productId"));
  if (!parsed.success) {
    return { error: "Invalid product.", success: null };
  }
  try {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: parsed.data, deletedAt: null },
        select: { id: true, sku: true, name: true },
      });
      if (!product) {
        throw new CatalogActionError("Active product not found.");
      }
      const deletedAt = new Date();
      await tx.product.update({
        where: { id: product.id },
        data: { deletedAt },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "product.soft_deleted",
        targetEntity: "Product",
        targetId: product.id,
        metadata: { name: product.name, sku: product.sku, deletedAt: deletedAt.toISOString() },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }
  revalidateCatalog();
  return { error: null, success: "Product archived; order history remains intact." };
}

export async function createSolarKitAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("catalog");
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(191),
      slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(191),
      description: z.string().trim().min(5).max(20_000),
      price: priceSchema,
      taxCategory: z.enum(TAX_CATEGORIES).default("STANDARD_16"),
    })
    .safeParse({
      name: value(formData, "name"),
      slug: value(formData, "slug"),
      description: value(formData, "description"),
      price: value(formData, "price"),
      taxCategory: value(formData, "taxCategory") || "STANDARD_16",
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid solar kit details.", success: null };
  }

  const rawIds = formData.getAll("productIds");
  const rawQuantities = formData.getAll("quantities");
  if (
    rawIds.length === 0 ||
    rawIds.length !== rawQuantities.length ||
    rawIds.some((item) => typeof item !== "string") ||
    rawQuantities.some((item) => typeof item !== "string")
  ) {
    return { error: "Choose at least one product component.", success: null };
  }
  const componentsResult = z
    .array(z.object({ productId: idSchema, quantity: stockSchema.refine((count) => count > 0) }))
    .min(1)
    .max(20)
    .safeParse(
      rawIds.flatMap((id, index) => {
        if (typeof id !== "string" || id.trim() === "") {
          return [];
        }
        const quantity = rawQuantities[index];
        if (typeof quantity !== "string") {
          return [];
        }
        return [{ productId: id, quantity }];
      }),
    );
  if (!componentsResult.success) {
    return {
      error: componentsResult.error.issues[0]?.message ?? "Invalid kit components.",
      success: null,
    };
  }
  if (new Set(componentsResult.data.map((item) => item.productId)).size !== componentsResult.data.length) {
    return { error: "Select each product only once in the kit.", success: null };
  }
  const price = decimalPrice(parsed.data.price);
  if (price.gt("99999999.99")) {
    return { error: "Price exceeds the supported KES range.", success: null };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: {
          id: { in: componentsResult.data.map((item) => item.productId) },
          deletedAt: null,
        },
        select: { id: true, name: true },
      });
      if (products.length !== componentsResult.data.length) {
        throw new CatalogActionError("Every kit component must be an active product.");
      }
      const kit = await tx.solarKit.create({
        data: {
          name: parsed.data.name,
          slug: parsed.data.slug,
          description: parsed.data.description,
          price,
          taxCategory: parsed.data.taxCategory,
          items: {
            create: componentsResult.data.map((component) => ({
              productId: component.productId,
              quantity: component.quantity,
            })),
          },
        },
        select: { id: true },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "solar_kit.created",
        targetEntity: "SolarKit",
        targetId: kit.id,
        metadata: {
          name: parsed.data.name,
          slug: parsed.data.slug,
          priceKes: price.toFixed(2),
          taxCategory: parsed.data.taxCategory,
          components: componentsResult.data.map((component) => ({
            productId: component.productId,
            quantity: component.quantity,
          })),
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateCatalog();
  return { error: null, success: "Solar kit created." };
}

export async function softDeleteSolarKitAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("catalog");
  const parsed = idSchema.safeParse(value(formData, "kitId"));
  if (!parsed.success) {
    return { error: "Invalid solar kit.", success: null };
  }
  try {
    await prisma.$transaction(async (tx) => {
      const kit = await tx.solarKit.findFirst({
        where: { id: parsed.data, deletedAt: null },
        select: { id: true, name: true, slug: true },
      });
      if (!kit) {
        throw new CatalogActionError("Active solar kit not found.");
      }
      const deletedAt = new Date();
      await tx.solarKit.update({
        where: { id: kit.id },
        data: { deletedAt },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "solar_kit.soft_deleted",
        targetEntity: "SolarKit",
        targetId: kit.id,
        metadata: { name: kit.name, slug: kit.slug, deletedAt: deletedAt.toISOString() },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }
  revalidateCatalog();
  return { error: null, success: "Solar kit archived." };
}
