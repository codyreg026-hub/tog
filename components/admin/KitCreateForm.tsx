"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createSolarKitAction } from "@/app/admin/catalog/actions";
import type { AdminActionState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ProductOption = { id: string; name: string };
type ComponentRow = { key: number };

export function KitCreateForm({ products }: { products: ProductOption[] }) {
  const [state, formAction, isPending] = useActionState(createSolarKitAction, {
    error: null,
    success: null,
  } satisfies AdminActionState);
  const [rows, setRows] = useState<ComponentRow[]>([{ key: 0 }]);
  const [nextKey, setNextKey] = useState(1);

  function addRow() {
    setRows((current) => [...current, { key: nextKey }]);
    setNextKey((current) => current + 1);
  }

  function removeRow(key: number) {
    setRows((current) => current.length > 1 ? current.filter((row) => row.key !== key) : current);
  }

  return (
    <form action={formAction} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="text-lg font-bold text-slate-950">Create solar kit</h2>
        <p className="mt-1 text-sm text-slate-600">Bundle active catalog products with their per-kit quantities.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Kit name
          <Input maxLength={191} minLength={2} name="name" required />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          URL slug
          <Input maxLength={191} name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Bundle price (KES)
          <Input inputMode="decimal" name="price" pattern="[0-9]+(\.[0-9]{1,2})?" required />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Tax category
          <select className="h-10 rounded-md border border-input bg-white px-3 text-sm" defaultValue="STANDARD_16" name="taxCategory">
            <option value="STANDARD_16">Standard-rated</option>
            <option value="EXEMPT">Exempt</option>
            <option value="ZERO_RATED">Zero-rated</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
          Description
          <textarea className="min-h-20 rounded-md border border-input bg-white px-3 py-2 text-sm" maxLength={20000} minLength={5} name="description" required />
        </label>
      </div>
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-800">Bundle components</h3>
          <Button onClick={addRow} size="sm" type="button" variant="outline">
            <Plus aria-hidden="true" /> Add component
          </Button>
        </div>
        {rows.map((row, index) => (
          <div className="grid gap-2 sm:grid-cols-[1fr_9rem_auto]" key={row.key}>
            <label className="grid gap-1 text-xs font-semibold text-slate-600">
              Product {index + 1}
              <select className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800" defaultValue="" name="productIds">
                <option value="">Select a product</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>{product.name}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-600">
              Quantity
              <Input defaultValue="1" min={1} name="quantities" type="number" />
            </label>
            <Button
              aria-label={`Remove component row ${index + 1}`}
              className="self-end"
              disabled={rows.length === 1}
              onClick={() => removeRow(row.key)}
              size="icon"
              type="button"
              variant="ghost"
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        ))}
      </div>
      {state.error ? <p aria-live="polite" className="text-sm text-red-700" role="alert">{state.error}</p> : null}
      {state.success ? <p aria-live="polite" className="text-sm text-emerald-700" role="status">{state.success}</p> : null}
      <Button className="w-full bg-emerald-700 text-white hover:bg-emerald-800 sm:w-fit" disabled={isPending || products.length === 0} type="submit">
        {isPending ? "Creating kit..." : "Create kit"}
      </Button>
      {products.length === 0 ? <p className="text-sm text-amber-800">Add active products before creating a kit.</p> : null}
    </form>
  );
}
