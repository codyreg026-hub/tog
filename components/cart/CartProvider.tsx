"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

const CART_STORAGE_KEY = "tog_solar_cart_v1";
const MAX_KIT_QUANTITY = 99;

type CartItemBase = {
  id: string;
  slug: string;
  name: string;
  unitPriceKes: number;
  quantity: number;
};

export type ProductCartItem = CartItemBase & {
  itemType: "PRODUCT";
  maxStock: number;
};

export type KitCartItem = CartItemBase & {
  itemType: "KIT";
  includedItemsSummary: string[];
};

export type CartItem = ProductCartItem | KitCartItem;

type CartContextValue = {
  items: CartItem[];
  totalItems: number;
  subtotalKes: number;
  addItem: (item: CartItem) => boolean;
  updateQuantity: (itemType: CartItem["itemType"], id: string, quantity: number) => void;
  removeItem: (itemType: CartItem["itemType"], id: string) => void;
  clearCart: () => void;
  isOpen: boolean;
  setIsOpen: Dispatch<SetStateAction<boolean>>;
  isHydrated: boolean;
};

const CartContext = createContext<CartContextValue | null>(null);

function isCartItem(value: unknown): value is CartItem {
  if (
    typeof value !== "object" ||
    value === null ||
    !("id" in value) ||
    typeof value.id !== "string" ||
    !("slug" in value) ||
    typeof value.slug !== "string" ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !("unitPriceKes" in value) ||
    typeof value.unitPriceKes !== "number" ||
    !Number.isFinite(value.unitPriceKes) ||
    value.unitPriceKes < 0 ||
    !("quantity" in value) ||
    typeof value.quantity !== "number" ||
    !Number.isInteger(value.quantity) ||
    value.quantity < 1 ||
    !("itemType" in value)
  ) {
    return false;
  }

  if (value.itemType === "PRODUCT") {
    return (
      "maxStock" in value &&
      typeof value.maxStock === "number" &&
      Number.isInteger(value.maxStock) &&
      value.maxStock > 0
    );
  }

  if (value.itemType === "KIT") {
    return (
      "includedItemsSummary" in value &&
      Array.isArray(value.includedItemsSummary) &&
      value.includedItemsSummary.every(
        (summary: unknown) => typeof summary === "string",
      )
    );
  }

  return false;
}

function normalizeStoredItems(value: unknown[]): CartItem[] {
  const validItems: CartItem[] = [];
  let discardedCount = 0;

  for (const entry of value) {
    if (!isCartItem(entry)) {
      discardedCount += 1;
      continue;
    }

    const storedItem: CartItem =
      entry.itemType === "PRODUCT"
        ? {
            ...entry,
            quantity: Math.min(entry.quantity, entry.maxStock),
          }
        : {
            ...entry,
            quantity: Math.min(entry.quantity, MAX_KIT_QUANTITY),
          };
    const duplicateIndex = validItems.findIndex(
      (item) =>
        item.itemType === storedItem.itemType && item.id === storedItem.id,
    );

    if (duplicateIndex >= 0) {
      const existing = validItems[duplicateIndex];
      if (existing.itemType === "PRODUCT" && storedItem.itemType === "PRODUCT") {
        const maxStock = Math.min(existing.maxStock, storedItem.maxStock);
        validItems[duplicateIndex] = {
          ...storedItem,
          maxStock,
          quantity: Math.min(maxStock, existing.quantity + storedItem.quantity),
        };
      } else if (existing.itemType === "KIT" && storedItem.itemType === "KIT") {
        validItems[duplicateIndex] = {
          ...storedItem,
          quantity: Math.min(
            MAX_KIT_QUANTITY,
            existing.quantity + storedItem.quantity,
          ),
        };
      }
      continue;
    }

    validItems.push(storedItem);
  }

  if (discardedCount > 0) {
    console.warn(
      `Discarded ${discardedCount} invalid item(s) from the saved cart.`,
    );
  }
  return validItems;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const itemsRef = useRef<CartItem[]>([]);

  const commitItems = useCallback((nextItems: CartItem[]) => {
    itemsRef.current = nextItems;
    setItems(nextItems);
  }, []);

  useEffect(() => {
    try {
      const storedValue = window.localStorage.getItem(CART_STORAGE_KEY);
      if (storedValue === null) {
        commitItems([]);
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(storedValue);
      } catch (error: unknown) {
        if (!(error instanceof SyntaxError)) {
          throw error;
        }
        console.warn("Saved cart data is invalid JSON and will be cleared.");
        parsed = [];
      }

      if (Array.isArray(parsed)) {
        const storedItems: unknown[] = parsed;
        commitItems(normalizeStoredItems(storedItems));
      } else {
        console.warn("Saved cart data is not an array and will be cleared.");
        commitItems([]);
      }
    } catch {
      console.warn("Unable to restore the saved cart from localStorage.");
    } finally {
      setIsHydrated(true);
    }
  }, [commitItems]);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      console.warn("Unable to persist the cart to localStorage.");
    }
  }, [isHydrated, items]);

  const addItem = useCallback(
    (item: CartItem): boolean => {
      if (!isCartItem(item)) {
        return false;
      }

      const currentItems = itemsRef.current;
      const existing = currentItems.find(
        (cartItem) =>
          cartItem.itemType === item.itemType && cartItem.id === item.id,
      );
      const currentQuantity = existing?.quantity ?? 0;
      const maxQuantity =
        item.itemType === "PRODUCT" ? item.maxStock : MAX_KIT_QUANTITY;
      const boundedCurrentQuantity = Math.min(currentQuantity, maxQuantity);
      const nextQuantity = Math.min(
        maxQuantity,
        boundedCurrentQuantity + item.quantity,
      );

      if (existing && nextQuantity === currentQuantity) {
        return false;
      }

      const nextItem = { ...item, quantity: nextQuantity };
      const nextItems = existing
        ? currentItems.map((cartItem) =>
            cartItem.itemType === item.itemType && cartItem.id === item.id
              ? nextItem
              : cartItem,
          )
        : [...currentItems, nextItem];
      commitItems(nextItems);
      return nextQuantity > currentQuantity;
    },
    [commitItems],
  );

  const updateQuantity = useCallback(
    (itemType: CartItem["itemType"], id: string, quantity: number) => {
      if (!Number.isFinite(quantity)) {
        return;
      }
      const currentItems = itemsRef.current;
      const existing = currentItems.find(
        (item) => item.itemType === itemType && item.id === id,
      );
      if (!existing) {
        return;
      }

      const maxQuantity =
        existing.itemType === "PRODUCT"
          ? existing.maxStock
          : MAX_KIT_QUANTITY;
      const nextQuantity = Math.min(
        maxQuantity,
        Math.max(1, Math.floor(quantity)),
      );
      if (nextQuantity === existing.quantity) {
        return;
      }

      commitItems(
        currentItems.map((item) =>
          item.itemType === itemType && item.id === id
            ? { ...item, quantity: nextQuantity }
            : item,
        ),
      );
    },
    [commitItems],
  );

  const removeItem = useCallback(
    (itemType: CartItem["itemType"], id: string) => {
      commitItems(
        itemsRef.current.filter(
          (item) => item.itemType !== itemType || item.id !== id,
        ),
      );
    },
    [commitItems],
  );

  const clearCart = useCallback(() => {
    commitItems([]);
  }, [commitItems]);

  const totalItems = useMemo(
    () => items.reduce((total, item) => total + item.quantity, 0),
    [items],
  );
  const subtotalKes = useMemo(
    () =>
      items.reduce(
        (totalCents, item) =>
          totalCents + Math.round(item.unitPriceKes * 100) * item.quantity,
        0,
      ) / 100,
    [items],
  );

  const value = useMemo(
    () => ({
      items,
      totalItems,
      subtotalKes,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      isOpen,
      setIsOpen,
      isHydrated,
    }),
    [
      items,
      totalItems,
      subtotalKes,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      isOpen,
      isHydrated,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider.");
  }
  return context;
}
