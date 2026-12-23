import Link from "next/link";
import { PrintSopsButton } from "@/components/admin/PrintSopsButton";
import {
  getAdminCapabilitiesForUser,
  requirePageRoleLevel,
} from "@/lib/rbac";
import {
  getAuthorityTierLabel,
  hasMinRole,
  type AdminCapability,
  type AdminCapabilities,
  type UserRole,
} from "@/lib/roles";

export const dynamic = "force-dynamic";

type SopLink = {
  href: string;
  label: string;
  capability?: AdminCapability;
  capabilities?: AdminCapability[];
  minRole?: UserRole;
};

type SopSection = {
  id: string;
  title: string;
  audience: string;
  minRole: UserRole;
  steps: string[];
  links: SopLink[];
};

const SOP_SECTIONS: SopSection[] = [
  {
    id: "account-security",
    title: "Account Security & Credential Handoff",
    audience: "All staff (L1+)",
    minRole: "TECHNICIAN",
    steps: [
      "Use only the account assigned to you. Never share passwords, sign-in links, session cookies, checkout tokens, or callback secrets.",
      "New staff credentials are created by an authorized Super Admin and must be handed over through a separate secure channel. Do not send passwords in quote notes, customer email, or an audit-log note.",
      "Staff cannot currently change their own password through /account; that self-service action is customer-only. Ask a Super Admin to reset a lower-ranked staff password. The reset revokes that user's sessions. Super Admins cannot reset their own or a peer's password in the staff UI; arrange their credential rotation through the approved platform-operator procedure.",
      "Report a lost device or suspected credential exposure immediately. Super Admin role changes, custom-role changes, suspension, and staff password resets revoke affected sessions; sign in again only after the account change is confirmed.",
    ],
    links: [
      { href: "/admin/users", label: "Accounts", minRole: "SALES_AGENT" },
      { href: "/admin/audit", label: "Audit Logs", minRole: "SUPER_ADMIN" },
    ],
  },
  {
    id: "field-execution",
    title: "Field Execution & Site Survey",
    audience: "All staff (L1+); field steps apply to assigned technicians",
    minRole: "TECHNICIAN",
    steps: [
      "Before travelling, review the assigned survey, preferred date, county, town, and customer contact. The system stores a preferred date, not a confirmed appointment time window; confirm the visit time with the customer using the approved contact process.",
      "Only update work assigned to your technician account and still active. Move the survey from SCHEDULED or ASSIGNED to IN_PROGRESS before completing it.",
      "Record internal observations in Technician Notes. Keep the Customer Completion Summary concise, factual, and suitable for the customer to read; it is separate from private technician notes.",
      "A completion update requires a customer-facing summary and a warranty status. Upload only relevant, permitted inspection images to the assigned active survey; do not put private customer information in public-facing text.",
      "For an installation order, pass verified inverter, battery, and panel serial numbers plus warranty and commissioning evidence to the authorized L2+ order-desk operator. Do not mark equipment handed over until commissioning and handover dates are recorded.",
    ],
    links: [
      { href: "/admin/field", label: "Field Dispatch", capability: "dispatch" },
      { href: "/admin/surveys", label: "Site Surveys", capability: "surveys" },
    ],
  },
  {
    id: "customer-data-rights",
    title: "Customer Privacy, Export & Anonymization Requests",
    audience: "All staff (L1+); account data changes are customer self-service",
    minRole: "TECHNICIAN",
    steps: [
      "For an access/export request, direct the customer to sign in to their own account and use the data download control. Staff must not export another customer's records using their own account or send exported data to an unverified recipient.",
      "For correction, objection, or deletion/anonymization requests, verify the customer's identity through the approved support process and escalate promptly to the privacy/data-protection owner and Super Admin. Do not promise that statutory financial records will be erased.",
      "The account anonymization workflow removes or obscures personal contact/location data and revokes access while preserving financial amounts, payment/tax references, approved refund records, equipment handover records, and audit history. Financial/tax records follow the approved five-year retention schedule.",
      "Share only the minimum information required to resolve the request. Never include technician-private notes, precise survey coordinates, credentials, or customer data in a general audit note or unsecured message.",
    ],
    links: [
      { href: "/privacy", label: "Privacy notice", minRole: "TECHNICIAN" },
      { href: "/admin/audit", label: "Audit Logs", minRole: "SUPER_ADMIN" },
    ],
  },
  {
    id: "installation-handover-records",
    title: "Equipment Serials, Warranty & Commissioning Handover",
    audience: "Sales, Operations and Super Admin (L2+)",
    minRole: "SALES_AGENT",
    steps: [
      "After a paid order reaches the installation/fulfillment stage, the L2+ order-desk operator with Orders access records the verified inverter, battery, and solar-panel serial numbers, warranty start/end dates and terms, commissioning status, and handover notes in the order installation record.",
      "Use manufacturer labels and signed commissioning/handover evidence; do not infer serial numbers or warranty coverage. Warranty end dates cannot precede start dates, and HANDED_OVER requires both commissioning and handover dates.",
      "Updates are audited. Correct mistakes through a new authorized update with the source evidence retained; do not remove or overwrite source financial records. Customers can view the saved handover summary from their order/receipt.",
    ],
    links: [
      { href: "/admin/orders", label: "Orders & Installation Records", capability: "orders" },
    ],
  },
  {
    id: "customer-onboarding",
    title: "Assisted Customer Account Onboarding",
    audience: "Sales and Operations (L2+)",
    minRole: "SALES_AGENT",
    steps: [
      "Create customer accounts only for customers who need assisted onboarding. Verify the customer's name, unique email, and Kenyan mobile number; do not invent a placeholder email address.",
      "Sales Agents and Operations Managers can create CUSTOMER (L0) accounts. Staff accounts and custom-role governance are restricted to Super Admins.",
      "The initial password is not emailed automatically. Hand it over separately through an approved secure channel. Explain how the customer can sign in and use their customer account to see their own orders, surveys, and eligible quotes.",
    ],
    links: [
      { href: "/admin/users", label: "Accounts & Customer Onboarding", minRole: "SALES_AGENT" },
    ],
  },
  {
    id: "quote-preparation",
    title: "Custom Engineering Quotes & Installation Fee",
    audience: "Sales and Operations (L2+)",
    minRole: "SALES_AGENT",
    steps: [
      "Use the catalog builder to search by SKU, name, or category and check current displayed stock before promising immediate dispatch. The server re-reads active catalog prices when a draft is saved.",
      "Use the canonical Kenyan county selector and verify customer contact and site details. An eligible IN_PROGRESS or COMPLETED survey can prefill and link to a quote.",
      "The suggested installation fee is 10% of the product-line subtotal, rounded to cents; service lines are excluded. Keep Auto rate selected unless an Operations Manager or Super Admin approves a manual override.",
      "Only Level 3+ staff can add custom service lines or set a manual installation fee. Quote Notes are customer-facing and appear on the quote document; never put internal approvals or pricing rationale there. Use the organization's approved internal record for that rationale.",
      "Review the subtotal, fee, total, customer details, notes, and validity date before marking the quote sent. The email action records the delivery attempt; resend through the quote desk if needed.",
    ],
    links: [
      { href: "/admin/quotes", label: "Custom Quotes", capability: "quotes" },
    ],
  },
  {
    id: "quote-conversion",
    title: "Quote-to-Order Conversion & Stock Timing",
    audience: "Sales and Operations (L2+)",
    minRole: "SALES_AGENT",
    steps: [
      "Only convert an accepted, unexpired quote, and convert it once. Conversion checks that quoted products are active and that current stock is sufficient.",
      "Cash conversion creates a pending-cash order. M-Pesa conversion requires a whole-KES total and starts an STK Push to the customer's phone; confirm the customer has the correct phone available.",
      "Conversion does not reserve stock. Stock is deducted only when payment is confirmed, so availability can change while an order is pending. Follow up promptly and verify the order status before promising fulfillment.",
      "If an STK request times out or the customer reports paying after a timeout, check Daraja activity and the order before retrying. Do not create another order or prompt until the prior request is reconciled.",
    ],
    links: [
      { href: "/admin/quotes", label: "Custom Quotes", capability: "quotes" },
      { href: "/admin/orders", label: "Orders", capability: "orders" },
    ],
  },
  {
    id: "catalog-content",
    title: "Catalog, Case Studies & Knowledge Hub",
    audience: "Sales and Operations (L2+)",
    minRole: "SALES_AGENT",
    steps: [
      "Standard Sales access is read-only for prices; stock is visible in the quote builder. Catalog edits, stock adjustments, pricing, project editing, and blog publishing require the relevant Operations-level capability.",
      "Before changing inventory, verify the physical receipt or supplier record. Do not archive products that are still needed to preserve order history or kit records.",
      "Review case-study system details, locations, claims, and permissions for any customer information before saving. Blog content is plain text; validate technical claims and use an approved HTTPS cover-image URL if one is needed.",
      "The service coverage counties in Site Settings describe displayed coverage; public survey validation currently accepts the canonical Kenya county list rather than enforcing that configured subset.",
    ],
    links: [
      { href: "/admin/catalog", label: "Catalog & Stock", capability: "catalog" },
      { href: "/admin/projects", label: "Case Studies", capability: "projects" },
      { href: "/admin/blog", label: "Knowledge Hub", capability: "blog" },
    ],
  },
  {
    id: "manual-pricing",
    title: "Manual Quote Pricing Overrides",
    audience: "Operations and Super Admin (L3+)",
    minRole: "OPERATIONS_MANAGER",
    steps: [
      "Use manual installation-fee or service pricing only when the job scope justifies it and you hold Level 3+ authority. Lower-tier custom roles cannot bypass the server-side pricing restriction by editing submitted form data.",
      "Do not enter internal reasons in Quote Notes: those notes are shown to the customer. Record the approval rationale in the organization's approved internal process.",
      "Recheck catalog prices and the final total before sending. Quote saves and workflow changes are audited; the application does not currently provide a separate internal pricing-approval note field.",
    ],
    links: [
      { href: "/admin/quotes", label: "Custom Quotes", capability: "quotes" },
    ],
  },
  {
    id: "cash-confirmation",
    title: "Cash Payment Confirmation",
    audience: "Operations and Super Admin (L3+)",
    minRole: "OPERATIONS_MANAGER",
    steps: [
      "Confirm cash only after physical funds or a verified bank/till receipt is received and matched to the correct order.",
      "Enter the actual receipt/reference. Confirmation marks the order paid and decrements its product/kit component stock transactionally; if stock cannot be decremented, resolve the inventory discrepancy before confirming again.",
      "The order confirmation and audit entry are committed together. Provide the customer with the correct order receipt and follow the configured cash payment instructions.",
    ],
    links: [
      { href: "/admin/orders", label: "Orders", capability: "orders" },
    ],
  },
  {
    id: "stock-reconciliation",
    title: "M-Pesa STK Timeouts & Stock Reconciliation",
    audience: "Operations and Super Admin (L3+)",
    minRole: "OPERATIONS_MANAGER",
    steps: [
      "A timeout does not prove that Daraja rejected an STK request. Check the Daraja portal/statement and customer's payment status before initiating another prompt.",
      "Payment confirmation checks the exact order amount and claims the pending order once. If concurrent orders consume available stock first, the transaction cannot complete the stock decrement; escalate promptly and reconcile the provider charge with the customer.",
      "Do not change stock merely to force a payment callback through. Verify physical inventory, agree on backorder/fulfillment or an external refund, and record the outcome using approved business procedures.",
      "Stock is not reserved at checkout or quote conversion. Use current stock as an availability check, not as a guarantee until payment is confirmed and the order is reconciled.",
    ],
    links: [
      { href: "/admin/orders", label: "Orders", capability: "orders" },
      { href: "/admin/catalog", label: "Catalog & Stock", capability: "catalog" },
    ],
  },
  {
    id: "refund-ledger",
    title: "Two-Step M-Pesa/Cash Refund Approval",
    audience: "Operations and Super Admin (L3+)",
    minRole: "OPERATIONS_MANAGER",
    steps: [
      "Only L3 Finance/Operations with Orders and Refunds capability can initiate a reason-coded request on a PAID order. Enter the amount, method, unique finance request reference, reason code, and explanation. PENDING_APPROVAL reserves the requested amount; approved and pending requests cannot exceed the paid balance.",
      "A distinct L4 Super Admin must approve or reject. The requester cannot approve their own request. Rejection requires a reason and releases the balance reservation.",
      "Do not execute an M-Pesa B2C/reversal or cash payout when initiating a request. The application does not send money or call Safaricom payout APIs.",
      "Only after L4 approval should Finance execute the real-world M-Pesa B2C/reversal or cash disbursement. Retain provider/cash payout evidence in the approved finance process; the request reference is not proof of payout.",
      "After the payout and external KRA process, record the issued eTIMS credit note number on the refunded order in the order desk. The application stores the reference; it does not issue the credit note or move money.",
      "Approval updates the order's approved refunded total but does not restore stock. If the order qualifies for cancellation and policy requires inventory restoration, cancel it separately with a reason code and verify stock afterward.",
    ],
    links: [
      { href: "/admin/orders", label: "Orders & Refund Ledger", capability: "orders" },
      { href: "/admin/catalog", label: "Catalog & Stock", capability: "catalog" },
    ],
  },
  {
    id: "launch-settings",
    title: "Pre-Launch Site Settings Checklist",
    audience: "Super Admin (L4)",
    minRole: "SUPER_ADMIN",
    steps: [
      "Replace seeded TOG Solar branding with the approved Olivian Group company name, logo, brand color, tagline, and announcement. Verify the announcement CTA points to the implemented /book-survey route or another live page.",
      "Set verified sales/support/WhatsApp contacts, monitored email, office address, and operating hours. Confirm every published value is approved for customer display.",
      "Enter only verified M-Pesa Paybill/Till display details and clear payment instructions, cash instructions, the active EPRA licence, and approved warranty wording. Checkout uses M-Pesa STK Push and cash; Paybill display text does not mean an inbound C2B callback is implemented.",
      "Before sending quotes or receipts, verify the company KRA PIN, current EPRA licence, approved customer-facing phone/email, and M-Pesa Paybill/Till/account label. Do not publish examples, placeholders, or unverified payment instructions.",
      "Use document status rules: PAID, DISPATCHED, DELIVERED, PARTIALLY_REFUNDED, and REFUNDED orders may show a Payment Receipt only when the persisted receipt number exists; PENDING_PAYMENT and PENDING_CASH orders show an Unpaid Proforma Invoice, never proof of payment; FAILED and CANCELLED orders have no receipt or proforma document.",
      "Enable VAT only after confirming registration and KRA PIN. Configure the standard rate and whether listed prices include VAT; classify catalog and quote lines correctly. These settings are snapshot onto new orders and quotes.",
      "Record the eTIMS invoice number only for a PAID order and only after the official invoice is issued through the external KRA process. Record an eTIMS credit note number only after the L4-approved refund and external credit note issuance.",
      "Set the service counties and social links. Survey booking currently validates against all 47 counties, not only this configured service-area list.",
      "Keep database, Better Auth, Daraja, Cloudinary, email, and SMS secrets in the deployment environment, never in Site Settings. Confirm production migrations, encrypted backup/restore, callback secret, and provider smoke tests before opening public traffic.",
      "Before launch, verify the sender domain in Resend, configure and verify SPF, DKIM, and DMARC DNS records, and send a controlled test email. The readiness check confirms only that email configuration is present; it cannot verify DNS or deliverability. Never record API keys in the sign-off notes.",
      "Use Operational Drills & Go-Live Readiness to review live configuration checks and record an audited L4 sign-off only after all checks and role-based tabletop drills pass.",
    ],
    links: [
      { href: "/admin/settings", label: "Site Settings", capability: "settings" },
      { href: "/admin/readiness", label: "Operational Drills & Go-Live Readiness", minRole: "OPERATIONS_MANAGER" },
      { href: "/admin/audit", label: "Audit Logs", minRole: "SUPER_ADMIN" },
    ],
  },
  {
    id: "transactional-email",
    title: "Transactional Email & Sender-Domain Verification",
    audience: "Super Admin (L4) and platform operator",
    minRole: "SUPER_ADMIN",
    steps: [
      "Store RESEND_API_KEY and EMAIL_FROM in the deployment secret manager. Confirm the sender address belongs to the domain verified in Resend; readiness reports presence/status only and never displays credential values.",
      "Publish and verify the provider's SPF and DKIM DNS records, and configure DMARC with the approved monitoring/enforcement policy. Allow DNS propagation and confirm the domain status in Resend before cutover.",
      "Send a controlled staging message and verify delivery, sender identity, reply-to, and authentication results in the received headers. Exercise password reset and quote delivery; review structured warnings for skipped or failed sends.",
      "Do not paste credentials, reset links, customer data, or full message contents into the go-live audit notes. Email delivery is best-effort, so monitor failures and resolve them without repeating payment or business mutations.",
    ],
    links: [
      { href: "/admin/readiness", label: "Operational Drills & Go-Live Readiness", minRole: "OPERATIONS_MANAGER" },
      { href: "/admin/audit", label: "Audit Logs", minRole: "SUPER_ADMIN" },
    ],
  },
  {
    id: "operational-drills",
    title: "Payment Reconciliation & Incident Escalation",
    audience: "All staff (L1+); incident coordination L3/L4",
    minRole: "TECHNICIAN",
    steps: [
      "If an STK prompt times out, do not assume payment failed and do not create another order or prompt immediately. Ask the customer to retain their M-Pesa confirmation, then have L2/L3 reconcile the order and provider activity.",
      "Successful callbacks validate the amount and receipt and atomically claim a pending order, assign its receipt, decrement stock once, and persist a payment event. Duplicate/replayed callbacks are idempotent. Verify the order status and receipt in the order desk; do not manually mark an M-Pesa order paid or repeat stock changes.",
      "If the order remains pending, amount/receipt details conflict, stock cannot be decremented, or the provider shows a charge without a paid order, escalate to L3 Operations/Finance and the platform operator. Preserve the order reference, time, and provider evidence; never share callback secrets or raw callback payloads.",
      "For production incidents, L3/L4 follow the production cutover runbook: verify callback authorization and audit evidence, protect the customer from duplicate collection, check current backups/migration health, and escalate through approved on-call/support contacts in Site Settings.",
      "L1 technicians report field, upload, or account-security issues to the desk; L2 Sales owns customer/order follow-up; L3 coordinates reconciliation and finance; L4 owns privileged decisions, incident escalation, and launch sign-off. Do not use shared accounts to bypass role boundaries.",
    ],
    links: [
      { href: "/admin/orders", label: "Orders", capability: "orders" },
      { href: "/admin/readiness", label: "Operational Drills & Go-Live Readiness", minRole: "OPERATIONS_MANAGER" },
    ],
  },
  {
    id: "custom-role-governance",
    title: "Custom Staff Role Governance",
    audience: "Super Admin (L4)",
    minRole: "SUPER_ADMIN",
    steps: [
      "Create job roles at the lowest suitable base tier (L1, L2, or L3) and enable only the capabilities needed for the role's work.",
      "A custom role grants module access but does not override stricter authority checks for cash confirmation, L3 refund initiation, L4 refund approval, paid-order cancellation, manual quote pricing, or Super Admin-only account administration.",
      "When editing a custom role, review every assigned user and capability impact. Role edits and assignments are audited and revoke affected user sessions.",
      "The account-management UI cannot create another Super Admin. Never share accounts to work around that boundary.",
    ],
    links: [
      { href: "/admin/users", label: "Accounts & Custom Roles", minRole: "SUPER_ADMIN" },
      { href: "/admin/audit", label: "Audit Logs", minRole: "SUPER_ADMIN" },
    ],
  },
  {
    id: "weekly-audit",
    title: "Weekly AdminAuditLog Review",
    audience: "Operations and Super Admin (L3+)",
    minRole: "OPERATIONS_MANAGER",
    steps: [
      "L3 Operations Managers with both Orders and Refunds access can review and export financial/order events only. L4 Super Admins can review and export the complete audit log, including account and system administration events.",
      "Use actor ID and recorded role, action, target, time range, and before/after details to investigate unusual activity. Preserve the CSV export and related external receipts/provider evidence under the organization's audit policy.",
      "Audit logs are read-only through the application; database-level immutability is not enforced. Restrict production database access and retain protected backups.",
    ],
    links: [
      { href: "/admin/audit", label: "Financial Audit", minRole: "OPERATIONS_MANAGER", capabilities: ["orders", "refunds"] },
    ],
  },
];

function canOpenLink(
  link: SopLink,
  role: UserRole,
  capabilities: AdminCapabilities,
): boolean {
  const meetsRole = !link.minRole || hasMinRole(role, link.minRole);
  const meetsCapabilities = link.capabilities
    ? link.capabilities.every((capability) => capabilities[capability])
    : !link.capability || capabilities[link.capability];
  return meetsRole && meetsCapabilities;
}

export default async function StaffSopsPage() {
  const actor = await requirePageRoleLevel("TECHNICIAN");
  const capabilities = await getAdminCapabilitiesForUser(actor.id, actor.role);
  const visibleSections = SOP_SECTIONS.filter((section) =>
    hasMinRole(actor.role, section.minRole),
  );

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
            Internal operations handbook
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
            Staff SOPs &amp; Launch Runbook
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            Role-aware procedures for account security, customer service,
            fieldwork, orders, and launch operations.
          </p>
        </div>
        <PrintSopsButton />
      </div>

      <article className="print-document-sheet mx-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="mb-6 border-b border-slate-200 pb-5">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-800">
            Olivian Group · Internal
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Staff SOPs &amp; Launch Runbook
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Audience: {getAuthorityTierLabel(actor.role)}. Use the online
            handbook as the current reference; printed copies may become stale.
          </p>
        </header>

        <nav
          aria-label="Runbook contents"
          className="mb-8 rounded-xl border border-slate-200 bg-slate-50 p-4 print:hidden"
        >
          <h3 className="font-semibold text-slate-950">Quick jump</h3>
          <ol className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            {visibleSections.map((section) => (
              <li key={section.id}>
                <Link
                  className="text-emerald-800 underline-offset-4 hover:underline"
                  href={`#${section.id}`}
                >
                  {section.title}
                </Link>
              </li>
            ))}
          </ol>
        </nav>

        <div className="grid gap-5">
          {visibleSections.map((section, index) => {
            const availableLinks = section.links.filter((link) =>
              canOpenLink(link, actor.role, capabilities),
            );
            return (
              <section
                aria-labelledby={`${section.id}-heading`}
                className="scroll-mt-6 rounded-xl border border-slate-200 p-4 sm:p-5 print:break-inside-avoid print:rounded-none print:border-x-0 print:border-t-0 print:px-0"
                id={section.id}
                key={section.id}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                      SOP {index + 1} · {section.audience}
                    </p>
                    <h3
                      className="mt-1 text-lg font-bold text-slate-950"
                      id={`${section.id}-heading`}
                    >
                      {section.title}
                    </h3>
                  </div>
                </div>
                <ol className="mt-4 grid list-decimal gap-2 pl-5 text-sm leading-6 text-slate-700">
                  {section.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                {availableLinks.length ? (
                  <div className="mt-4 flex flex-wrap gap-2 print:hidden">
                    {availableLinks.map((link) => (
                      <Link
                        className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-900"
                        href={link.href}
                        key={`${link.href}-${link.label}`}
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      </article>
    </div>
  );
}
