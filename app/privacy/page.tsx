import Link from "next/link";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const settings = await getSiteSettingsOrDefault();
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Privacy notice
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          How {settings.companyName} handles your information
        </h1>
        <p className="mt-4 max-w-3xl leading-7 text-slate-600">
          This notice explains how information is used when you browse the
          storefront, place an order, create an account, or request a site
          survey. It describes the practices of {settings.companyName} under
          Kenya&apos;s Data Protection Act, 2019. It should be read with the
          acknowledgment shown on account, checkout, and survey forms.
        </p>
      </header>

      <div className="space-y-8 text-sm leading-7 text-slate-700">
        <section>
          <h2 className="text-lg font-bold text-slate-950">Information we collect</h2>
          <p className="mt-2">
            Depending on the service you request, we collect your name, email,
            Kenyan phone number, account credentials, order and quote details,
            delivery address, and payment references. A site survey also uses
            property type, roof details, preferred date, energy-use figures,
            directions, and notes you provide. If you choose a map pin or
            device GPS, we collect the exact coordinates and, for device GPS,
            its reported accuracy. Assigned staff may add inspection
            photographs and commissioning, equipment-serial, and warranty
            handover details.
          </p>
          <p className="mt-2">
            M-Pesa payments are handled through Safaricom Daraja. The store
            keeps the order payment status and relevant checkout or receipt
            references; it does not ask for or store bank-card details.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Why we use it</h2>
          <p className="mt-2">
            We use contact details to create and secure accounts, confirm
            orders, arrange delivery and installation, send receipts and
            service updates, and answer support requests. Address and
            coordinates help the team locate and assess a site. Order,
            payment, serial-number, warranty, and handover details help fulfil
            the sale, provide after-sales support, prevent misuse, and meet
            legal recordkeeping duties. Forms record the privacy notice version
            and the time you acknowledge it. Device GPS is collected only when
            you choose that option and approve the browser prompt; a map pin is
            submitted only when you confirm it.
          </p>
          <p className="mt-2">
            Depending on the activity, processing is needed to take steps you
            request or perform a contract, comply with legal obligations,
            protect legitimate business and safety interests, or act on a
            consent choice. You may withdraw consent where consent is the
            applicable basis; doing so does not undo processing already
            completed or prevent processing that has another lawful basis.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Service providers and sharing</h2>
          <p className="mt-2">
            Data is shared with providers only as needed. Safaricom processes
            M-Pesa STK Push payments; the app stores payment status and
            references, not card details. Cloudinary stores authorized survey
            inspection photographs. Resend may deliver email and
            Africa&apos;s Talking may deliver SMS when configured. Hosting and
            database providers store the application and its records.
            OpenStreetMap&apos;s Nominatim receives the town or county search
            text you enter, and OpenStreetMap serves map tiles. These providers
            may process information outside Kenya; applicable safeguards are
            used for cross-border transfers. The site does not currently use
            Stripe, card processing, advertising trackers, or analytics tags.
          </p>
          <p className="mt-2">
            We do not sell customer information. We may disclose records where
            required by law, to protect people or the service, or to resolve a
            payment or service dispute.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Storage and protection</h2>
          <p className="mt-2">
            Passwords are stored as hashes, not readable passwords. Staff
            access to account, order, and survey records is role-restricted.
            Statutory tax and financial records are retained for at least five
            years, or longer where required for a tax, audit, warranty, or
            dispute matter. Other personal data is kept only as long as
            reasonably needed for the requested service, support, security,
            and applicable legal duties. Backups may persist until their
            scheduled rotation.
          </p>
          <p className="mt-2">
            No online service can promise zero risk. Please use a unique
            password and contact support promptly if you think someone else
            has accessed your account.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Your choices and rights</h2>
          <p className="mt-2">
            Subject to the Data Protection Act and its exceptions, you may
            request access to or correction of your information, object to
            processing, withdraw consent where applicable, or request deletion
            or anonymization. You can download an account-data export and
            request account anonymization from your account page. Anonymization
            removes account credentials and contact or site-location details
            from linked records; required financial, tax, warranty, and audit
            history is retained in an anonymized or minimized form where the
            law requires it. This permanently deactivates the account.
          </p>
          <p className="mt-2">
            For a request you cannot make through your account, contact{" "}
            {settings.supportEmail ? (
              <a className="font-medium underline" href={`mailto:${settings.supportEmail}`}>
                {settings.supportEmail}
              </a>
            ) : (
              "our support team"
            )}
            {settings.supportPhone ? ` at ${settings.supportPhone}` : ""}. We
            may ask for information needed to verify your identity. You may
            also lodge a complaint with Kenya&apos;s Office of the Data
            Protection Commissioner.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Related information</h2>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            <li><Link className="font-medium text-emerald-800 underline underline-offset-4" href="/cookies">Cookie and location details</Link></li>
            <li><Link className="font-medium text-emerald-800 underline underline-offset-4" href="/terms">Terms of sale and service</Link></li>
          </ul>
        </section>
      </div>
    </main>
  );
}
