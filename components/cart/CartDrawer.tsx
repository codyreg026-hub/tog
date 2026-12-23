"use client";

import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatKes } from "@/lib/format";
import { useCart, type CartItem } from "@/components/cart/CartProvider";

function maxQuantity(item: CartItem): number {
  return item.itemType === "PRODUCT" ? item.maxStock : 99;
}

export function CartDrawer() {
  const {
    items,
    totalItems,
    subtotalKes,
    updateQuantity,
    removeItem,
    clearCart,
    isOpen,
    setIsOpen,
    isHydrated,
  } = useCart();

  return (
    <Sheet onOpenChange={setIsOpen} open={isOpen}>
      <SheetContent
        className="flex w-full max-w-[28rem] flex-col gap-0 border-l border-slate-200 bg-white p-0 sm:max-w-[28rem]"
        side="right"
      >
        <SheetHeader className="border-b border-slate-100 bg-slate-50 px-5 py-5 pr-14">
          <div className="flex items-center justify-between gap-3">
            <div>
              <SheetTitle className="flex items-center gap-2 text-slate-950">
                <ShoppingBag aria-hidden="true" className="size-5 text-brand-ink" />
                Your shopping cart
              </SheetTitle>
              <SheetDescription className="mt-1">
                {totalItems} {totalItems === 1 ? "item" : "items"} selected
              </SheetDescription>
            </div>
            <Badge
              className="border-amber-200 bg-amber-50 text-amber-900"
              variant="outline"
            >
              {formatKes(subtotalKes)}
            </Badge>
          </div>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col">
          {items.length > 0 ? (
            <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
              {items.map((item) => (
                <li className="py-5" key={`${item.itemType}-${item.id}`}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          className={
                            item.itemType === "KIT"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-slate-50 text-slate-700"
                          }
                          variant="outline"
                        >
                          {item.itemType === "KIT" ? "Solar kit" : "Product"}
                        </Badge>
                        {item.itemType === "PRODUCT" ? (
                          <span className="text-xs text-slate-500">
                            {item.maxStock} in stock
                          </span>
                        ) : null}
                      </div>
                      <Link
                        className="mt-2 block font-semibold leading-5 text-slate-900 hover:text-brand-ink"
                        href={
                          item.itemType === "PRODUCT"
                            ? `/shop/${item.slug}`
                            : `/kits#${item.slug}`
                        }
                        onClick={() => setIsOpen(false)}
                      >
                        {item.name}
                      </Link>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatKes(item.unitPriceKes)} each
                      </p>
                      {item.itemType === "KIT" && item.includedItemsSummary.length > 0 ? (
                        <ul className="mt-2 grid gap-1 text-xs leading-5 text-slate-500">
                          {item.includedItemsSummary.slice(0, 3).map((summary) => (
                            <li key={summary}>{summary}</li>
                          ))}
                          {item.includedItemsSummary.length > 3 ? (
                            <li>
                              +{item.includedItemsSummary.length - 3} more components
                            </li>
                          ) : null}
                        </ul>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold text-slate-950">
                        {formatKes(item.unitPriceKes * item.quantity)}
                      </p>
                      <Button
                        aria-label={`Remove ${item.name} from cart`}
                        className="mt-2 h-8 px-2 text-slate-500 hover:text-red-700"
                        onClick={() => removeItem(item.itemType, item.id)}
                        size="sm"
                        type="button"
                        variant="ghost"
                      >
                        <Trash2 aria-hidden="true" className="size-3.5" />
                        Remove
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-slate-200 p-1">
                    <Button
                      aria-label={`Decrease ${item.name} quantity`}
                      className="size-8 rounded-full"
                      disabled={item.quantity <= 1}
                      onClick={() =>
                        updateQuantity(item.itemType, item.id, item.quantity - 1)
                      }
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <Minus aria-hidden="true" className="size-4" />
                    </Button>
                    <span
                      aria-label={`${item.quantity} items`}
                      className="min-w-6 text-center text-sm font-semibold text-slate-800"
                    >
                      {item.quantity}
                    </span>
                    <Button
                      aria-label={`Increase ${item.name} quantity`}
                      className="size-8 rounded-full"
                      disabled={item.quantity >= maxQuantity(item)}
                      onClick={() =>
                        updateQuantity(item.itemType, item.id, item.quantity + 1)
                      }
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <Plus aria-hidden="true" className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-8 py-12 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                <ShoppingBag aria-hidden="true" className="size-6" />
              </span>
              <h2 className="mt-4 text-lg font-bold text-slate-950">
                {isHydrated ? "Your cart is empty" : "Restoring your cart"}
              </h2>
              <p className="mt-2 max-w-xs text-sm leading-6 text-slate-600">
                {isHydrated
                  ? "Explore solar equipment and pre-built kits to get started."
                  : "Checking this device for saved cart items."}
              </p>
              {isHydrated ? (
                <Button asChild className="mt-5" variant="outline">
                  <Link href="/shop" onClick={() => setIsOpen(false)}>
                    Browse equipment
                  </Link>
                </Button>
              ) : null}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 bg-slate-50 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-700">Subtotal</p>
              <p className="mt-1 text-xs text-slate-500">
                Delivery and final installation costs are confirmed separately.
              </p>
            </div>
            <p className="text-xl font-extrabold text-slate-950">
              {formatKes(subtotalKes)}
            </p>
          </div>
          <div className="mt-4 grid gap-2">
            {items.length > 0 ? (
              <SheetClose asChild>
                <Link
                  className="inline-flex h-11 items-center justify-center rounded-full bg-brand px-5 text-sm font-bold text-brand-ink transition hover:bg-brand-hover"
                  href="/checkout"
                >
                  Proceed to Checkout
                </Link>
              </SheetClose>
            ) : (
              <Button
                className="h-11 rounded-full"
                disabled
                type="button"
              >
                Proceed to Checkout
              </Button>
            )}
            {items.length > 0 ? (
              <Link
                className="py-2 text-center text-sm font-medium text-slate-600 underline-offset-4 hover:text-slate-950 hover:underline"
                href="/cart"
                onClick={() => setIsOpen(false)}
              >
                View full cart
              </Link>
            ) : null}
            <Button
              className="h-10 rounded-full text-slate-600"
              disabled={items.length === 0}
              onClick={clearCart}
              type="button"
              variant="ghost"
            >
              Clear Cart
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
