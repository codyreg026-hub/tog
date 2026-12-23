import "server-only";

import { z } from "zod";
import type { OrderItemType } from "@prisma/client";

const kitSnapshotSchema = z
  .array(
    z
      .object({
        productId: z.string().min(1).max(191),
        quantity: z.number().int().positive(),
      })
      .strict(),
  )
  .min(1);

export type StockOrderItem = {
  itemType: OrderItemType;
  productId: string | null;
  kitId: string | null;
  includedProductItemsJson: string | null;
  quantity: number;
};

export type StockTransaction = {
  product: {
    updateMany(args: {
      where: { id: string; stockCount: { gte: number } };
      data: { stockCount: { decrement: number } };
    }): Promise<{ count: number }>;
  };
};

export type StockRestorationTransaction = {
  product: {
    updateMany(args: {
      where: { id: string };
      data: { stockCount: { increment: number } };
    }): Promise<{ count: number }>;
  };
};

export class OrderStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderStockError";
  }
}

function collectRequiredStock(
  items: readonly StockOrderItem[],
): Map<string, number> {
  const requiredStock = new Map<string, number>();

  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new OrderStockError("Order contains an invalid item quantity.");
    }

    if (item.itemType === "SERVICE") {
      if (item.productId || item.kitId || item.includedProductItemsJson) {
        throw new OrderStockError("Order contains an invalid service line.");
      }
      continue;
    }

    if (item.itemType === "PRODUCT") {
      if (!item.productId || item.kitId) {
        throw new OrderStockError("Order contains an invalid product line.");
      }
      requiredStock.set(
        item.productId,
        (requiredStock.get(item.productId) ?? 0) + item.quantity,
      );
      continue;
    }

    if (
      item.itemType !== "KIT" ||
      !item.kitId ||
      item.productId ||
      !item.includedProductItemsJson
    ) {
      throw new OrderStockError("Order contains an invalid kit line.");
    }

    let snapshot: unknown;
    try {
      snapshot = JSON.parse(item.includedProductItemsJson);
    } catch {
      throw new OrderStockError("Order kit component snapshot is invalid.");
    }
    const parsedSnapshot = kitSnapshotSchema.safeParse(snapshot);
    if (!parsedSnapshot.success) {
      throw new OrderStockError("Order kit component snapshot is invalid.");
    }
    for (const component of parsedSnapshot.data) {
      requiredStock.set(
        component.productId,
        (requiredStock.get(component.productId) ?? 0) +
          component.quantity * item.quantity,
      );
    }
  }

  return requiredStock;
}

export async function decrementOrderStock(
  tx: StockTransaction,
  items: readonly StockOrderItem[],
): Promise<void> {
  const requiredStock = collectRequiredStock(items);
  for (const [productId, quantity] of requiredStock) {
    const updated = await tx.product.updateMany({
      where: { id: productId, stockCount: { gte: quantity } },
      data: { stockCount: { decrement: quantity } },
    });
    if (updated.count !== 1) {
      throw new OrderStockError(
        `Insufficient stock while confirming payment for product ${productId}.`,
      );
    }
  }
}

export async function restoreOrderStock(
  tx: StockRestorationTransaction,
  items: readonly StockOrderItem[],
): Promise<void> {
  const requiredStock = collectRequiredStock(items);
  for (const [productId, quantity] of requiredStock) {
    const updated = await tx.product.updateMany({
      where: { id: productId },
      data: { stockCount: { increment: quantity } },
    });
    if (updated.count !== 1) {
      throw new OrderStockError(
        `Could not restore stock for product ${productId}.`,
      );
    }
  }
}
