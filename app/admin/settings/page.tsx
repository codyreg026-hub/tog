import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { BrandSettingsFields } from "@/components/admin/BrandSettingsFields";
import { updateSiteSettingsAction } from "@/app/admin/settings/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getSiteSettings } from "@/lib/site-settings";
import { requirePageCapability } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const actor = await requirePageCapability("settings");
  const canEditCommercialIdentity = actor.role === "SUPER_ADMIN";
  const settings = await getSiteSettings();

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-brand-ink">
          Platform configuration
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Site Settings
        </h1>
        <p className="mt-2 text-slate-600">
          These values power the storefront header, contact details, service coverage, and footer.
        </p>
      </div>

      <AdminActionForm
        action={updateSiteSettingsAction}
        className="gap-6"
        submitClassName="h-11 bg-brand text-brand-ink hover:bg-brand-hover"
        submitLabel="Save & publish settings"
      >
        <BrandSettingsFields
          brandColorHex={settings.brandColorHex}
          companyName={settings.companyName}
          logoSubtext={settings.logoSubtext}
          logoUrl={settings.logoUrl}
        />

        <Card className="border-slate-200 bg-white">
          <CardHeader><CardTitle className="text-lg">Company identity</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Logo subtext
              <Input defaultValue={settings.logoSubtext} maxLength={191} name="logoSubtext" required />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
              Tagline
              <Input defaultValue={settings.tagline} maxLength={191} name="tagline" required />
            </label>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader><CardTitle className="text-lg">Announcement bar</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-3 text-sm font-semibold text-slate-700 sm:col-span-2">
              <input
                className="size-4 accent-emerald-700"
                defaultChecked={settings.announcementEnabled}
                name="announcementEnabled"
                type="checkbox"
                value="true"
              />
              Show announcement in the global header
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
              Announcement text
              <textarea className="min-h-20 rounded-md border border-input bg-white px-3 py-2 text-sm" defaultValue={settings.announcementText} maxLength={5000} name="announcementText" />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              CTA label
              <Input defaultValue={settings.announcementCtaLabel} maxLength={191} name="announcementCtaLabel" />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              CTA local path
              <Input defaultValue={settings.announcementCtaHref} maxLength={191} name="announcementCtaHref" placeholder="/services" />
            </label>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader><CardTitle className="text-lg">Contact & dispatch</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Sales phone
              <Input defaultValue={settings.salesPhone} maxLength={32} name="salesPhone" readOnly={!canEditCommercialIdentity} />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Support phone
              <Input defaultValue={settings.supportPhone} maxLength={32} name="supportPhone" readOnly={!canEditCommercialIdentity} />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              WhatsApp number
              <Input defaultValue={settings.whatsappNumber} maxLength={32} name="whatsappNumber" />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Official / support email
              <Input defaultValue={settings.supportEmail} maxLength={191} name="supportEmail" type="email" readOnly={!canEditCommercialIdentity} />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
              Physical address
              <textarea className="min-h-16 rounded-md border border-input bg-white px-3 py-2 text-sm read-only:bg-slate-50" maxLength={5000} name="headOfficeAddress" defaultValue={settings.headOfficeAddress} readOnly={!canEditCommercialIdentity} />
              <span className="text-xs font-normal text-slate-500">
                Shown on the storefront footer and printable order and quote documents.
              </span>
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
              Operating hours
              <textarea className="min-h-16 rounded-md border border-input bg-white px-3 py-2 text-sm" maxLength={5000} name="operatingHours" defaultValue={settings.operatingHours} required />
            </label>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader><CardTitle className="text-lg">Payment, licensing & warranties</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              M-Pesa Paybill / Till display
              <Input defaultValue={settings.mpesaPaybillOrTill} maxLength={191} name="mpesaPaybillOrTill" readOnly={!canEditCommercialIdentity} placeholder="Paybill / Till · Account Order Number" />
              <span className="text-xs font-normal text-slate-500">
                Printed on customer payment details. Include the account label, for example “Account Order Number”.
              </span>
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
              M-Pesa payment instructions
              <textarea className="min-h-20 rounded-md border border-input bg-white px-3 py-2 text-sm" maxLength={5000} name="mpesaPaymentInstructions" defaultValue={settings.mpesaPaymentInstructions} />
              <span className="text-xs font-normal text-slate-500">
                Optional. Printed on receipts/invoices and quotes when provided.
              </span>
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
              Cash payment instructions
              <textarea className="min-h-20 rounded-md border border-input bg-white px-3 py-2 text-sm" maxLength={5000} name="cashPaymentInstructions" defaultValue={settings.cashPaymentInstructions} />
              <span className="text-xs font-normal text-slate-500">
                Optional. Leave blank to omit cash instructions from customer documents.
              </span>
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              EPRA license number
              <Input defaultValue={settings.epraLicenseNumber} maxLength={191} name="epraLicenseNumber" readOnly={!canEditCommercialIdentity} placeholder="License details, if applicable" />
              <span className="text-xs font-normal text-slate-500">
                Displayed in the storefront header/footer and on receipts and quotes.
              </span>
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Company KRA PIN
              <Input defaultValue={settings.companyKraPin ?? ""} maxLength={32} name="companyKraPin" readOnly={!canEditCommercialIdentity} />
              <span className="text-xs font-normal text-slate-500">
                Printed on receipts and quotes when configured; also required to enable VAT.
              </span>
            </label>
            {!canEditCommercialIdentity ? (
              <p className="text-xs text-slate-600 sm:col-span-2">
                Commercial identity details are read-only here. A Super Admin (L4) can update them.
              </p>
            ) : null}
            <label className="flex items-center gap-3 text-sm font-semibold text-slate-700 sm:col-span-2">
              <input
                className="size-4 accent-emerald-700"
                defaultChecked={settings.vatEnabled}
                disabled={!canEditCommercialIdentity}
                name="vatEnabled"
                type="checkbox"
                value="true"
              />
              Enable VAT calculations and tax display
            </label>
            {!canEditCommercialIdentity ? (
              <input
                name="vatEnabled"
                type="hidden"
                value={settings.vatEnabled ? "true" : "false"}
              />
            ) : null}
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Catalog prices
              <select
                className="h-10 rounded-md border border-input bg-white px-3 text-sm"
                defaultValue={settings.pricesIncludeVat ? "true" : "false"}
                disabled={!canEditCommercialIdentity}
                name="pricesIncludeVat"
              >
                <option value="true">Include VAT in standard-rated prices</option>
                <option value="false">Add VAT to standard-rated prices</option>
              </select>
              {!canEditCommercialIdentity ? (
                <input
                  name="pricesIncludeVat"
                  type="hidden"
                  value={settings.pricesIncludeVat ? "true" : "false"}
                />
              ) : null}
              <span className="text-xs font-normal text-slate-500">
                Applies only when VAT is enabled. Exempt and zero-rated lines
                are never charged standard VAT.
              </span>
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Standard VAT rate (basis points)
              <Input
                defaultValue={settings.standardVatRateBps}
                disabled={!canEditCommercialIdentity}
                max={10000}
                min={0}
                name="standardVatRateBps"
                step={1}
                type="number"
              />
              {!canEditCommercialIdentity ? (
                <input
                  name="standardVatRateBps"
                  type="hidden"
                  value={settings.standardVatRateBps}
                />
              ) : null}
              <span className="text-xs font-normal text-slate-500">
                1600 basis points = 16%. VAT defaults off and requires a
                company KRA PIN when enabled.
              </span>
            </label>
            {!canEditCommercialIdentity ? (
              <p className="text-xs text-slate-600 sm:col-span-2">
                VAT configuration is read-only here. A Super Admin (L4) can update it.
              </p>
            ) : null}
            <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
              Warranty highlight
              <textarea className="min-h-20 rounded-md border border-input bg-white px-3 py-2 text-sm" maxLength={5000} name="warrantyHighlightText" defaultValue={settings.warrantyHighlightText} />
            </label>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader><CardTitle className="text-lg">Service coverage & social links</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Service counties / areas (one per line)
              <textarea className="min-h-48 rounded-md border border-input bg-white px-3 py-2 text-sm" name="serviceCounties" defaultValue={settings.serviceCounties.join("\n")} required />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Social links (JSON array)
              <textarea className="min-h-48 rounded-md border border-input bg-white px-3 py-2 font-mono text-xs" name="socialLinksJson" defaultValue={JSON.stringify(settings.socialLinks, null, 2)} />
              <span className="text-xs font-normal text-slate-500">
                Use objects with a label and an https:// or mailto: href.
              </span>
            </label>
          </CardContent>
        </Card>
      </AdminActionForm>
    </div>
  );
}
