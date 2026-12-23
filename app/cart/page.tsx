import { CartPageClient } from "@/components/cart/CartPageClient";

export default function CartPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Your selection
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Shopping cart
        </h1>
      </div>
      <CartPageClient />
    </main>
  );
}
