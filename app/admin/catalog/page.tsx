import { PackageSearch, Plus, TriangleAlert } from "lucide-react";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { KitCreateForm } from "@/components/admin/KitCreateForm";
import {
  adjustProductStockAction,
  createProductAction,
  softDeleteProductAction,
  softDeleteSolarKitAction,
  updateCatalogPriceAction,
  updateCatalogTaxCategoryAction,
} from "@/app/admin/catalog/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { formatKes } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requirePageCapability } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function AdminCatalogPage() {
  await requirePageCapability("catalog");
  const [products, kits] = await Promise.all([
    prisma.product.findMany({
      where: { deletedAt: null },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        sku: true,
        category: true,
        price: true,
        taxCategory: true,
        stockCount: true,
      },
    }),
    prisma.solarKit.findMany({
      where: { deletedAt: null },
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true, stockCount: true } },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);
  const productOptions = products.map(({ id, name }) => ({ id, name }));

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Operations management
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Catalog & Stock
        </h1>
        <p className="mt-2 max-w-3xl text-slate-600">
          Maintain active catalog records, pricing, inventory counts, and curated solar bundles.
        </p>
      </div>

      <section aria-labelledby="products-heading" className="scroll-mt-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-950" id="products-heading">
              <PackageSearch aria-hidden="true" className="size-5 text-emerald-700" />
              Products
            </h2>
            <p className="mt-1 text-sm text-slate-600">{products.length} active catalog products</p>
          </div>
          <Button asChild size="sm" variant="outline">
            <a href="#add-product"><Plus aria-hidden="true" /> Add new product</a>
          </Button>
        </div>

        {products.length ? (
          <div className="grid gap-4">
            {products.map((product) => {
              const isLowStock = product.stockCount <= 5;
              return (
                <Card className="border-slate-200 bg-white" key={product.id}>
                  <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <CardTitle className="text-base">{product.name}</CardTitle>
                      <p className="mt-1 text-sm text-slate-500">
                        SKU {product.sku} · {product.category} · <span className="font-mono">{product.slug}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        className={isLowStock ? "border-amber-200 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-800"}
                        variant="outline"
                      >
                        {product.stockCount} in stock
                        {isLowStock ? <TriangleAlert aria-hidden="true" /> : null}
                      </Badge>
                      <span className="font-bold text-slate-950">{formatKes(Number(product.price))}</span>
                      <Badge variant="outline">{product.taxCategory.replaceAll("_", " ")}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-4 border-t border-slate-100 pt-4 xl:grid-cols-[1fr_17rem_auto]">
                    <div className="flex flex-wrap items-start gap-2">
                      <AdminActionForm action={adjustProductStockAction} className="flex flex-wrap items-end gap-2" submitLabel="+1">
                        <input name="productId" type="hidden" value={product.id} />
                        <input name="mode" type="hidden" value="INCREMENT" />
                      </AdminActionForm>
                      <AdminActionForm action={adjustProductStockAction} className="flex flex-wrap items-end gap-2" submitLabel="-1">
                        <input name="productId" type="hidden" value={product.id} />
                        <input name="mode" type="hidden" value="DECREMENT" />
                      </AdminActionForm>
                      <AdminActionForm action={adjustProductStockAction} className="flex flex-wrap items-end gap-2" submitLabel="Set count">
                        <input name="productId" type="hidden" value={product.id} />
                        <input name="mode" type="hidden" value="SET" />
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          Exact stock
                          <Input className="h-8 w-28" defaultValue={product.stockCount} min={0} name="exactCount" type="number" />
                        </label>
                      </AdminActionForm>
                    </div>
                    <AdminActionForm action={updateCatalogPriceAction} className="sm:grid-cols-[1fr_auto] sm:items-end" submitLabel="Update price">
                      <input name="itemType" type="hidden" value="PRODUCT" />
                      <input name="itemId" type="hidden" value={product.id} />
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Price (KES)
                        <Input defaultValue={Number(product.price).toFixed(2)} inputMode="decimal" name="price" required />
                      </label>
                    </AdminActionForm>
                    <AdminActionForm action={updateCatalogTaxCategoryAction} className="sm:grid-cols-[1fr_auto] sm:items-end" submitLabel="Update tax class">
                      <input name="itemType" type="hidden" value="PRODUCT" />
                      <input name="itemId" type="hidden" value={product.id} />
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Tax category
                        <select className="h-9 rounded-md border border-input bg-white px-2 text-sm" defaultValue={product.taxCategory} name="taxCategory">
                          <option value="STANDARD_16">Standard-rated</option>
                          <option value="EXEMPT">Exempt</option>
                          <option value="ZERO_RATED">Zero-rated</option>
                        </select>
                      </label>
                    </AdminActionForm>
                    <AdminActionForm action={softDeleteProductAction} className="xl:justify-items-end" submitLabel="Archive product">
                      <input name="productId" type="hidden" value={product.id} />
                    </AdminActionForm>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <SmartPromptBanner
            description="Add an active product to make it available in the storefront and quote builder."
            primaryAction={{ href: "#add-product", label: "Add a product" }}
            title="No active products yet"
          />
        )}

        <Card className="mt-6 scroll-mt-6 border-emerald-100 bg-white" id="add-product">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Plus aria-hidden="true" className="size-5 text-emerald-700" />
              Add New Product
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AdminActionForm action={createProductAction} className="gap-4" submitLabel="Create product">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="grid gap-1 text-sm font-medium text-slate-700">
                  Product name
                  <Input maxLength={191} minLength={2} name="name" required />
                </label>
                <label className="grid gap-1 text-sm font-medium text-slate-700">
                  URL slug
                  <Input maxLength={191} name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required />
                </label>
                <label className="grid gap-1 text-sm font-medium text-slate-700">
                  SKU
                  <Input maxLength={191} name="sku" required />
                </label>
                <label className="grid gap-1 text-sm font-medium text-slate-700">
                  Category
                  <Input maxLength={191} name="category" required />
                </label>
                <label className="grid gap-1 text-sm font-medium text-slate-700">
                  Tax category
                  <select className="h-10 rounded-md border border-input bg-white px-3 text-sm" defaultValue="STANDARD_16" name="taxCategory">
                    <option value="STANDARD_16">Standard-rated</option>
                    <option value="EXEMPT">Exempt</option>
                    <option value="ZERO_RATED">Zero-rated</option>
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-medium text-slate-700">
                  Price (KES)
                  <Input inputMode="decimal" name="price" required />
                </label>
                <label className="grid gap-1 text-sm font-medium text-slate-700">
                  Initial stock
                  <Input min={0} name="stockCount" required type="number" />
                </label>
                <label className="grid gap-1 text-sm font-medium text-slate-700 lg:col-span-3">
                  Description
                  <textarea className="min-h-20 rounded-md border border-input bg-white px-3 py-2 text-sm" maxLength={20000} minLength={5} name="description" required />
                </label>
                <label className="grid gap-1 text-sm font-medium text-slate-700 lg:col-span-2">
                  Specifications (JSON object)
                  <textarea className="min-h-24 rounded-md border border-input bg-white px-3 py-2 font-mono text-xs" maxLength={12000} name="specifications" placeholder={'{"ratedPowerW": 550}'} />
                </label>
                <label className="grid gap-1 text-sm font-medium text-slate-700">
                  Datasheet URL (optional)
                  <Input maxLength={2000} name="datasheetUrl" type="url" />
                </label>
              </div>
            </AdminActionForm>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="kits-heading" className="mt-12 scroll-mt-6">
        <div className="mb-4">
          <h2 className="text-xl font-bold text-slate-950" id="kits-heading">Pre-Built Solar Kits</h2>
          <p className="mt-1 text-sm text-slate-600">{kits.length} active bundles with component availability</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {kits.map((kit) => (
            <Card className="border-slate-200 bg-white" key={kit.id}>
              <CardHeader className="flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-base">{kit.name}</CardTitle>
                  <p className="mt-1 text-xs text-slate-500">{kit.slug} · {kit.taxCategory.replaceAll("_", " ")}</p>
                </div>
                <span className="font-bold text-slate-950">{formatKes(Number(kit.price))}</span>
              </CardHeader>
              <CardContent className="grid gap-4">
                <ul className="grid gap-1 text-sm text-slate-600">
                  {kit.items.map((item) => (
                    <li className="flex justify-between gap-3" key={item.productId}>
                      <span>{item.quantity} × {item.product.name} <span className="text-xs">({item.product.sku})</span></span>
                      <span className={item.product.stockCount <= 5 ? "font-semibold text-amber-800" : ""}>
                        {item.product.stockCount} in stock
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-[1fr_auto]">
                  <AdminActionForm action={updateCatalogPriceAction} className="sm:grid-cols-[1fr_auto] sm:items-end" submitLabel="Update price">
                    <input name="itemType" type="hidden" value="KIT" />
                    <input name="itemId" type="hidden" value={kit.id} />
                    <label className="grid gap-1 text-xs font-semibold text-slate-600">
                      Bundle price (KES)
                      <Input defaultValue={Number(kit.price).toFixed(2)} inputMode="decimal" name="price" required />
                    </label>
                  </AdminActionForm>
                  <AdminActionForm action={softDeleteSolarKitAction} className="sm:justify-items-end" submitLabel="Archive kit">
                    <input name="kitId" type="hidden" value={kit.id} />
                  </AdminActionForm>
                </div>
                <AdminActionForm action={updateCatalogTaxCategoryAction} className="border-t border-slate-100 pt-3 sm:grid-cols-[1fr_auto] sm:items-end" submitLabel="Update tax class">
                  <input name="itemType" type="hidden" value="KIT" />
                  <input name="itemId" type="hidden" value={kit.id} />
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">
                    Tax category
                    <select className="h-9 rounded-md border border-input bg-white px-2 text-sm" defaultValue={kit.taxCategory} name="taxCategory">
                      <option value="STANDARD_16">Standard-rated</option>
                      <option value="EXEMPT">Exempt</option>
                      <option value="ZERO_RATED">Zero-rated</option>
                    </select>
                  </label>
                </AdminActionForm>
              </CardContent>
            </Card>
          ))}
          {kits.length === 0 ? (
            <SmartPromptBanner
              description="Combine active catalog products into a pre-built system kit."
              primaryAction={{ href: "#add-kit", label: "Create a kit" }}
              title="No active kits yet"
            />
          ) : null}
        </div>
        <div className="mt-6" id="add-kit">
          <KitCreateForm products={productOptions} />
        </div>
      </section>
    </div>
  );
}
