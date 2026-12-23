import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";

export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const [session, siteSettings, products, kits] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    getSiteSettingsOrDefault(),
    prisma.product.findMany({
      where: { deletedAt: null },
      select: { id: true, taxCategory: true },
    }),
    prisma.solarKit.findMany({
      where: { deletedAt: null },
      select: { id: true, taxCategory: true },
    }),
  ]);
  const user = session
    ? await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { name: true, email: true, phone: true, isActive: true },
      })
    : null;

  return (
    <main className="min-h-[70vh] bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-ink">
            Secure checkout
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Complete your solar order
          </h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            Your final price and stock availability are confirmed securely against
            our live catalog before the order is placed.
          </p>
        </div>
        <CheckoutClient
          taxCategoriesByCartKey={Object.fromEntries([
            ...products.map((product) => [
              `PRODUCT:${product.id}`,
              product.taxCategory,
            ]),
            ...kits.map((kit) => [`KIT:${kit.id}`, kit.taxCategory]),
          ])}
          vatEnabled={siteSettings.vatEnabled}
          vatPricingMode={siteSettings.vatPricingMode}
          standardVatRateBps={siteSettings.standardVatRateBps}
          initialCustomer={
            user?.isActive
              ? {
                  name: user.name,
                  email: user.email,
                  phone: user.phone ?? "",
                }
              : null
          }
        />
      </div>
    </main>
  );
}
