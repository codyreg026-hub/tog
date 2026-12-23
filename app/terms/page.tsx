import Link from "next/link";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

export default async function TermsPage() {
  const settings = await getSiteSettingsOrDefault();
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Terms of sale and service
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Working with {settings.companyName}
        </h1>
        <p className="mt-4 max-w-3xl leading-7 text-slate-600">
          These terms explain the main steps for buying solar equipment and
          arranging installation work through this site. A written quotation,
          order confirmation, or signed work scope may add details for a
          particular project.
        </p>
      </header>

      <div className="space-y-8 text-sm leading-7 text-slate-700">
        <section>
          <h2 className="text-lg font-bold text-slate-950">Estimates and site conditions</h2>
          <p className="mt-2">
            Calculator results and online kit descriptions are planning
            information, not a final engineering design or promise that a
            particular system will suit every site. Roof structure, cable
            routes, appliance use, shading, battery location, grid conditions,
            and other site details can change the final design and cost. We
            confirm sizing, equipment, installation scope, and any extra work
            after the relevant checks or site survey.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Orders, stock, and payment</h2>
          <p className="mt-2">
            Prices are shown in Kenyan shillings unless stated otherwise.
            Availability is confirmed when an order is reviewed. Online orders
            are requests until accepted and, where required, paid. M-Pesa
            payment is processed through the Daraja prompt and confirmed
            against the payment response. Cash orders remain pending until an
            authorized staff member confirms the physical receipt. Cash and
            M-Pesa are the available payment methods; this site does not accept
            card payments.
          </p>
          <p className="mt-2">
            Delivery, installation, and site-specific work may be priced
            separately where the order or quotation says so. Use the payment
            details on the official order or invoice, and contact support if a
            payment reference does not appear on your receipt.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Installation and customer responsibilities</h2>
          <p className="mt-2">
            For a site visit or installation, provide accurate contact and
            property details, arrange safe access, and tell the team about
            relevant electrical or roof conditions. Do not rely on an online
            estimate as a substitute for a site inspection where one is
            required. Work and completion details are recorded against the
            confirmed scope.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Warranty and after-sales support</h2>
          <p className="mt-2">
            Warranty coverage depends on the equipment, manufacturer terms,
            installation scope, and the documents issued for your order.
            Product warranties can differ by component and may have conditions
            for use, maintenance, and installation. The public warranty status
            shown for a completed survey is a customer record, not a replacement
            for the manufacturer&apos;s warranty certificate or written terms.
            Where applicable, commissioning and handover records may include
            inverter, battery, and panel serial numbers, warranty dates, and
            completion notes. Ask for the applicable manufacturer documents
            and signed handover information when your system is commissioned.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Changes, cancellations, and questions</h2>
          <p className="mt-2">
            If you need to change an order, survey, or installation
            arrangement, contact support as soon as possible. Any cancellation,
            return, or refund is assessed against the agreed order terms and
            applicable Kenyan law; this site does not currently provide a
            self-service refund flow. Nothing in these terms removes rights
            that cannot be limited by law.
          </p>
          <p className="mt-2">
            Signed-in customers can download an account-data export or request
            account anonymization from the account page. Anonymization
            deactivates account access and removes or minimizes identifying
            contact and site details from linked records; legally required
            financial, tax, warranty, and audit history may be retained.
          </p>
          <p className="mt-2">
            These terms are governed by the laws of Kenya. If something is not
            clear, contact us using the current support details in the footer
            before placing an order.
          </p>
        </section>

        <p>
          For information about account, order, and survey data, read the{" "}
          <Link className="font-medium text-emerald-800 underline underline-offset-4" href="/privacy">
            privacy notice
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
