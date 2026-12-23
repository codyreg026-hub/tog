"use client";

import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart, type CartItem } from "@/components/cart/CartProvider";
import { Button } from "@/components/ui/button";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { formatKes } from "@/lib/format";

function maxQuantity(item: CartItem): number {
  return item.itemType === "PRODUCT" ? item.maxStock : 99;
}

export function CartPageClient() {
  const {
    items,
    totalItems,
    subtotalKes,
    clearCart,
    removeItem,
    updateQuantity,
    isHydrated,
  } = useCart();

  if (!isHydrated) {
    return (
      <div
        aria-live="polite"
        className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600"
        role="status"
      >
        Restoring your cart…
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <SmartPromptBanner
        description="Browse solar equipment or pre-built kits, then return here when you are ready."
        primaryAction={{ href: "/shop", label: "Browse equipment" }}
        secondaryAction={{ href: "/kits", label: "View solar kits" }}
        title="Your cart is empty"
        variant="default"
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-label="Cart items" className="rounded-2xl border border-slate-200 bg-white">
        <ul className="divide-y divide-slate-100 px-5">
          {items.map((item) => (
            <li className="py-5" key={`${item.itemType}-${item.id}`}>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {item.itemType === "KIT" ? "Pre-built kit" : "Solar equipment"}
                  </p>
                  <Link
                    className="mt-1 block font-semibold text-slate-950 hover:text-brand-ink"
                    href={item.itemType === "KIT" ? `/kits/${item.slug}` : `/shop/${item.slug}`}
                  >
                    {item.name}
                  </Link>
                  <p className="mt-1 text-sm text-slate-600">
                    {formatKes(item.unitPriceKes)} each
                    {item.itemType === "PRODUCT" ? ` · ${item.maxStock} in stock` : ""}
                  </p>
                  {item.itemType === "KIT" && item.includedItemsSummary.length > 0 ? (
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      Includes {item.includedItemsSummary.slice(0, 3).join(", ")}
                      {item.includedItemsSummary.length > 3
                        ? ` and ${item.includedItemsSummary.length - 3} more items`
                        : ""}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <p className="font-bold text-slate-950">
                    {formatKes(item.unitPriceKes * item.quantity)}
                  </p>
                  <Button
                    aria-label={`Remove ${item.name} from cart`}
                    onClick={() => removeItem(item.itemType, item.id)}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    Remove
                  </Button>
                </div>
              </div>
              <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-slate-200 p-1">
                <Button
                  aria-label={`Decrease ${item.name} quantity`}
                  disabled={item.quantity <= 1}
                  onClick={() => updateQuantity(item.itemType, item.id, item.quantity - 1)}
                  size="icon"
                  type="button"
                  variant="ghost"
                >
                  <Minus aria-hidden="true" className="size-4" />
                </Button>
                <span className="min-w-8 text-center text-sm font-semibold" aria-label={`${item.quantity} items`}>
                  {item.quantity}
                </span>
                <Button
                  aria-label={`Increase ${item.name} quantity`}
                  disabled={item.quantity >= maxQuantity(item)}
                  onClick={() => updateQuantity(item.itemType, item.id, item.quantity + 1)}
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
        <div className="flex flex-wrap justify-between gap-3 border-t border-slate-100 px-5 py-4">
          <Button asChild variant="outline">
            <Link href="/shop">Continue shopping</Link>
          </Button>
          <Button onClick={clearCart} type="button" variant="ghost">
            Clear cart
          </Button>
        </div>
      </section>

      <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-950">Order summary</h2>
        <p className="mt-2 text-sm text-slate-600">
          {totalItems} {totalItems === 1 ? "item" : "items"}
        </p>
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <span className="font-semibold text-slate-800">Subtotal</span>
          <span className="text-xl font-extrabold text-slate-950">{formatKes(subtotalKes)}</span>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-500">
          Delivery and any final installation costs are confirmed separately.
        </p>
        <Button asChild className="mt-5 w-full">
          <Link href="/checkout">Proceed to checkout</Link>
        </Button>
      </aside>
    </div>
  );
}
