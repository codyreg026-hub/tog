"use client";

import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/ToastProvider";
import { useCart } from "@/components/cart/CartProvider";

type ProductButtonProps = {
  id: string;
  slug: string;
  name: string;
  unitPriceKes: number;
  maxStock: number;
  className?: string;
};

type KitButtonProps = {
  id: string;
  slug: string;
  name: string;
  unitPriceKes: number;
  includedItemsSummary: string[];
  className?: string;
};

export function AddProductToCartButton({
  id,
  slug,
  name,
  unitPriceKes,
  maxStock,
  className,
}: ProductButtonProps) {
  const { addItem, isHydrated } = useCart();
  const { notify } = useToast();
  const outOfStock = maxStock < 1;

  function addProduct() {
    const added = addItem({
      itemType: "PRODUCT",
      id,
      slug,
      name,
      unitPriceKes,
      quantity: 1,
      maxStock,
    });

    if (added) {
      notify({ kind: "success", title: `${name} added to your cart.` });
    } else {
      notify({ kind: "error", title: "The available stock is already in your cart." });
    }
  }

  return (
    <Button
      className={className}
      disabled={!isHydrated || outOfStock}
      onClick={addProduct}
      title={
        outOfStock
          ? "This product is out of stock."
          : isHydrated
            ? undefined
            : "Restoring your saved cart."
      }
      type="button"
    >
      <ShoppingCart aria-hidden="true" className="size-4" />
      {outOfStock ? "Out of stock" : "Add to Cart"}
    </Button>
  );
}

export function AddKitToCartButton({
  id,
  slug,
  name,
  unitPriceKes,
  includedItemsSummary,
  className,
}: KitButtonProps) {
  const { addItem, isHydrated } = useCart();
  const { notify } = useToast();

  function addKit() {
    const added = addItem({
      itemType: "KIT",
      id,
      slug,
      name,
      unitPriceKes,
      quantity: 1,
      includedItemsSummary,
    });

    if (added) {
      notify({ kind: "success", title: `${name} added to your cart.` });
    } else {
      notify({ kind: "error", title: "This kit has reached the cart quantity limit." });
    }
  }

  return (
    <Button
      className={className}
      disabled={!isHydrated}
      onClick={addKit}
      title={isHydrated ? undefined : "Restoring your saved cart."}
      type="button"
    >
      <ShoppingCart aria-hidden="true" className="size-4" />
      Add Kit to Cart
    </Button>
  );
}
