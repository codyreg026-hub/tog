# TOG Solar — System Blueprint and Agent Rules

> **Audit snapshot:** 2026-12-14. This document describes the implemented application, not a feature wish list. The configured local MySQL database reports all 17 source migrations applied and an empty schema diff; run `npx prisma migrate status` against the actual deployment before rollout. No live payment, email, SMS, or object-storage credentials were tested.

## 1. System Overview & Architecture

### Stack and runtime

- Full-stack solar retail and installation application using the Next.js App Router, React, and strict TypeScript.
- The package manifest declares Next.js `^16.4.6`, React/React DOM `^19.3.1`, Prisma CLI/client `^7.10.1`, Tailwind CSS `^4.3.5`, TypeScript `^7.0.2`, Better Auth `^1.7.27`, and Zod `^4.6.7`. The application has been built with Next.js 16.4.6.
- Tailwind v4 is loaded from `app/globals.css` with `@import "tailwindcss";`, plus Leaflet CSS. `postcss.config.mjs` uses `@tailwindcss/postcss`. Local shadcn-style components use Radix primitives, class-variance-authority, and Lucide icons; `components.json` uses the New York style and `rsc: true`.
- Prisma is configured for MySQL (`provider = "mysql"`) in `prisma/schema.prisma`. Prisma 7 configuration and the migration/seed paths are in `prisma.config.ts`; `lib/prisma.ts` creates a `PrismaMariaDb` adapter client and caches it on `globalThis` outside production.
- The root layout loads site branding, navbar, footer, cart provider/drawer, Sonner toaster, and cookie consent. Most pages are Server Components; browser interactivity is isolated in client components.
- There is no root `middleware.ts` or `proxy.ts`. Page/layout, API, and server-action code performs authentication and authorization directly.

### Authentication, sessions, and roles

- Better Auth email/password authentication uses the Prisma MySQL adapter in `lib/auth.ts`. Its built-in credential account stores the password hash; the project seed uses Better Auth's `hashPassword`.
- `getCurrentUser()` in `lib/auth.ts` checks the current Better Auth session against persisted `User` and `Session` records, rejects inactive users and expired/mismatched sessions, and conditionally extends a session. Session cookies are HTTP-only, `SameSite=Lax`, and `Secure` in production.
- Login supports a remembered-session choice: the server sets a signed `tog_session_lifetime` cookie for one day or thirty days. `SessionSlidingRenewal` calls `/api/auth/renew` when the server indicates renewal is due. Better Auth's own sliding refresh is disabled; the application performs its own renewal.
- Role rank mapping is centralized in `lib/roles.ts` and re-exported by server-only `lib/rbac.ts`. `requireRoleLevel()` checks authentication, active status, and minimum rank. `requirePageRoleLevel()` redirects unauthenticated page visitors to `/login` and uses Next.js `forbidden()` for insufficient rank; `next.config.ts` enables `experimental.authInterrupts`.

| Rank | Role | Implemented scope |
|---|---|---|
| Level 4 | `SUPER_ADMIN` | User role/status management, audit-log access, and all lower-level portal capabilities. User actions protect the actor's own account, prevent assignment of another `SUPER_ADMIN` through the UI, and check that an active Super Admin remains. |
| Level 3 | `OPERATIONS_MANAGER` | Catalog and kit changes, stock and pricing, site settings, case-study editing, knowledge-hub article management, technician assignment, cash-payment confirmation, paid-order cancellation/refunds, custom service pricing on quotes, and logo upload. |
| Level 2 | `SALES_AGENT` | Order and survey desks, permitted survey scheduling/cancellation, order dispatch/delivery, unpaid-order cancellation, customer quote preparation and status updates, and receipt viewing. Price editing is not exposed at this level. |
| Level 1 | `TECHNICIAN` | Admin overview, field dispatch, and updates/uploads only for surveys assigned to the signed-in technician. |
| Level 0 | `CUSTOMER` | Public storefront, own customer dashboard and account; customer records are scoped by the signed-in user ID. |

`canManageUser(actorRole, targetRole)` only permits a strictly higher-ranked actor to manage a lower-ranked target. A client's role, owner ID, or technician assignment is not an authorization source. Built-in `UserRole` values remain stable database identifiers; UI job titles come from `getDefaultRoleTitle()` or the assigned custom-role name, while `getAuthorityTierLabel()` independently describes L0–L4 authority tiers.

L1–L3 staff can be assigned a Super Admin-managed custom job title. The assigned title keeps its `baseRole` as the user's rank and supplies explicit module capabilities (`dispatch`, `orders`, `refunds`, `surveys`, `quotes`, `catalog`, `projects`, `blog`, `settings`). With no custom role, built-in tier defaults apply; an inactive or base-role-mismatched custom role grants no module capabilities. `SUPER_ADMIN` always receives all capabilities. Pages, server actions, API routes, and sidebar navigation use capability resolution where applicable; capabilities do not bypass explicit rank-sensitive checks. Cash confirmation, refund recording, paid-order cancellation, manual quote pricing, and user/custom-role administration require their documented authority tier.

### External integrations and environment

- **Safaricom Daraja:** Server-only STK Push flow in `lib/mpesa.ts`, using OAuth and the sandbox or production Daraja API. Callback processing is at `/api/payments/mpesa/callback`. Missing credentials in non-production sandbox mode produce an explicit simulated checkout. Live Daraja calls are blocked outside `NODE_ENV=production`. The current code implements STK Push and its callback; it does **not** implement an inbound C2B/Paybill callback.
- **Cash:** The only other checkout method. There is no Stripe or card gateway integration.
- **Cloudinary:** Server-authorized inspection-photo uploads use signed Cloudinary requests. `CLOUDINARY_*` secrets are read server-side.
- **OpenStreetMap:** Leaflet displays OSM tiles. The survey location picker calls public Nominatim search from the browser using town/county text and uses browser device geolocation only after user action. A pin or GPS reading is needed to save a verified coordinate.
- **Email/SMS:** `lib/notifications.ts` optionally sends Resend email and Africa's Talking SMS. Marking a quote sent dispatches its tokenized document link by email and audits the delivery attempt; authorized staff can retry delivery. Credentials are server environment variables. WhatsApp is represented by generated `wa.me` links, including quote document sharing; there is no WhatsApp sending API integration.
- `.env.example` documents `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, optional `NEXT_PUBLIC_APP_URL`, `SEED_USER_PASSWORD`, `MPESA_ENVIRONMENT` and `MPESA_*` (including `MPESA_CALLBACK_SECRET`), `CLOUDINARY_*`, `RESEND_API_KEY`, `EMAIL_FROM`, and `AFRICASTALKING_*`. Values there are placeholders/blank. Do not copy real secrets into this file or into client code. In production, the M-Pesa callback route fails closed with `503` unless `MPESA_CALLBACK_SECRET` is configured; requests must provide it as `x-mpesa-callback-secret` or the `callbackSecret` callback URL query parameter. Local/sandbox callback testing may leave it unset; rate limiting remains enabled.

## 2. Database Schema & Domain Models (`prisma/schema.prisma`)

### Models

| Model | Main fields and purpose |
|---|---|
| `User` | Name, unique email, email verification flag, phone, `UserRole`, `isActive`, timestamps. Relations to auth accounts/sessions, customer orders/surveys/quotes, assigned surveys, authored blog posts/quotes, processed refunds, and audit records. |
| `CustomRole` | Unique name/slug, description, `StaffBaseRole` authority tier, `@db.Text` capability JSON, active flag and timestamps; assigned staff users retain the matching built-in `UserRole` through the optional `User.customRoleId` relation (`onDelete: SetNull`). |
| `Session` | Unique token, expiry, creation/update timestamps, IP/user-agent fields, owning user; indexed by user. |
| `Account` | Better Auth provider/account identifiers, credential password hash and provider tokens; user relation and provider/account uniqueness. Token/password-like columns are `@db.Text`. |
| `Verification` | Better Auth verification identifier, value, expiry, and timestamps; value is `@db.Text`. Also stores hashed, single-use customer password-reset tokens under the `customer-password-reset:` identifier prefix. |
| `Product` | Name, unique slug/SKU, category, `@db.Text` description/image/datasheet URLs, optional JSON specifications, `Decimal(10,2)` price, `TaxCategory`, `stockCount`, timestamps, `deletedAt`. Relations to kit components and order lines. |
| `SolarKit` | Name, unique slug, `@db.Text` description, `Decimal(10,2)` price, `TaxCategory`, timestamps, `deletedAt`; relations to components and order lines. |
| `SolarKitItem` | Composite primary key `(kitId, productId)`, quantity, kit/product relations; product deletion is restricted while kit components cascade with kit deletion. |
| `Order` | Unique `orderNumber`, optional customer relation, customer/contact and delivery snapshot, `OrderStatus`, `PaymentMethod`, optional unique deterministic `receiptNumber` assigned when paid, `Decimal(10,2)` subtotal, tax amount, total and refunded-total accumulator, VAT-enabled/pricing-mode snapshot, cancellation-after-payment flag, unique nullable M-Pesa checkout/receipt references, cash receipt reference, hashed checkout-token field, paid time, timestamps, and `deletedAt`; relations to items, refunds, and an optional converted quote. |
| `OrderItem` | Product, kit, or service line; quantity, `Decimal(10,2)` unit price and tax amount, `TaxCategory` snapshot, optional service description, and optional `@db.Text` JSON-string kit component snapshot. Order relation cascades; product/kit relations restrict deletion. |
| `InstallationCaseStudy` | Public project/case-study content, location/client type, `@db.Text` narrative fields, optional JSON equipment/performance metrics, PV/inverter/battery/savings decimals, completion date. |
| `BlogPost` | Unique slug, title/category, `@db.Text` excerpt/content/optional cover image URL, publication flag/date, optional author relation (`onDelete: SetNull`), timestamps and `deletedAt`; indexed for publication/category reads. |
| `SiteSurveyBooking` | Unique `bookingReference`; optional customer, assigned-technician, and quote relations; contact, county/town/full address, property/roof types, preferred date, recommended system sizing, kit slug, customer notes, private `technicianNotes`, customer-facing `customerCompletionSummary`, optional `WarrantyStatus`, `@db.Text` inspection-photo URL list, coordinates/provenance/accuracy, status and timestamps. |
| `Refund` | Order relation (`onDelete: Restrict`), `Decimal(10,2)` amount, payment method, unique finance request reference, `@db.Text` reason, `RefundStatus` (`PENDING_APPROVAL`, `APPROVED`, `REJECTED`), L3 requester/time, optional L4 approver/time, and optional `@db.Text` rejection reason. Requester and approver relations use `onDelete: Restrict`; pending and approved refunds reserve the paid balance, while rejected requests release it. |
| `Quote` | Unique quote number; optional survey/customer links (`SetNull`); customer contact/location snapshot; validated quote lines in `@db.Text` JSON with line tax classifications/snapshots; subtotal, installation fee, installation tax, tax amount, and total as `Decimal(10,2)`; installation `TaxCategory`, VAT-enabled/pricing-mode snapshot, `QuoteStatus`, expiry, `@db.Text` notes, optional unique converted-order link, creator relation (`Restrict`), and timestamps. |
| `AdminAuditLog` | Actor ID/role, action, mapped resource name/ID, optional JSON details, creation timestamp; actor relation and actor/resource indexes. |
| `SiteSettings` | Singleton-style `id = "default"` row containing company branding, logo URL and brand color, announcements, sales/support/WhatsApp contacts, physical address (`headOfficeAddress`), operating hours, M-Pesa Paybill/Till plus M-Pesa and cash instructions, EPRA/warranty text, optional company KRA PIN, VAT-enabled toggle and VAT pricing mode, service coverage and social links. Commercial identity and payment display values can only be changed by a Super Admin. Counties/social links are stored as JSON strings in `@db.Text` columns and parsed by `lib/site-settings.ts`; document and storefront payment/brand content comes from these settings or the centralized fallback. |

### Enums, relations, and status workflows

- Enums: `UserRole`, `StaffBaseRole` (`TECHNICIAN`, `SALES_AGENT`, `OPERATIONS_MANAGER`), `OrderStatus`, `PaymentMethod` (`MPESA`, `CASH`), `RefundStatus` (`PENDING_APPROVAL`, `APPROVED`, `REJECTED`), `TaxCategory` (`STANDARD_16`, `EXEMPT`, `ZERO_RATED`), `VatPricingMode` (`UNCONFIGURED`, `TAX_EXCLUSIVE`, `TAX_INCLUSIVE`), `OrderItemType` (including `SERVICE` for quote-created labor lines), `QuoteStatus` (`DRAFT`, `SENT`, `ACCEPTED`, `EXPIRED`, `CONVERTED`, `CANCELLED`), `SiteSurveyStatus`, `SiteSurveyPropertyType`, `SiteSurveyRoofType`, `CoordinateSource`, and `WarrantyStatus`.
- Persisted monetary values use Prisma `Decimal`; product, kit, order, and order-item prices use MySQL `Decimal(10,2)`. Survey/case-study measurements use purpose-specific decimal precision. JSON fields use Prisma `Json`; long text uses `@db.Text`.
- Soft deletion is implemented on `Product`, `SolarKit`, `Order`, and `BlogPost`. Storefront/catalog/order/blog reads filter archived records; order and item history is retained. Other models do not have `deletedAt`.
- **Order lifecycle:** checkout creates `PENDING_CASH` or `PENDING_PAYMENT`; successful M-Pesa callback or authorized cash confirmation advances to `PAID` and assigns a deterministic `RCP-YYYY-<orderNumber>` receipt number; sales fulfillment advances `PAID → DISPATCHED → DELIVERED`. Checkout re-reads live catalog classifications and calculates tax per line. VAT defaults off; enabling it requires both a company KRA PIN and an explicit inclusive/exclusive pricing mode. Orders snapshot subtotal, tax, line classifications/tax, and pricing mode so receipts remain stable if settings later change. Sales can cancel unpaid orders; Operations Managers/Super Admins can cancel paid orders before delivery, atomically restoring stock once and preserving `cancelledAfterPayment`. L3 Operations Managers with Orders and Refunds capabilities initiate refund requests only on `PAID` orders. The order row is locked while the available balance is checked against both approved and pending requests, preventing concurrent over-reservation. A distinct L4 Super Admin approves or rejects each pending request; approval updates `refundedTotal`, rejection releases the reservation, and both decisions are audited transactionally. External refund payouts are manual and happen only after approval. Callback/payment failure can cancel an M-Pesa order. The enum also contains `PENDING`, `PROCESSING`, and `COMPLETED` legacy/compatibility values. Stock decrement occurs with payment confirmation, not reservation at checkout.
- **Quote lifecycle:** Level 2+ staff create/edit `DRAFT` quotes, mark them `SENT`, then record customer acceptance. Product lines inherit live catalog tax classifications; service and installation lines carry explicit classifications. Quote totals calculate line-level tax server-side and snapshot subtotal, VAT mode, and tax amounts. Expired sent quotes transition to `EXPIRED`. Only an accepted, unexpired, unconverted quote can create an order. Conversion rechecks active catalog products and available stock; it creates the order, quote conversion, and audit entries transactionally. Cash orders become `PENDING_CASH`; M-Pesa conversion requires a whole-KES total, creates `PENDING_PAYMENT`, then initiates Daraja STK Push and stores the checkout reference. An initiation failure attempts to cancel the order and reopen the quote, with both outcomes audited. Product stock is not reserved, so availability can still change before payment confirmation. Sales Agents cannot set service or installation prices.
- **Survey lifecycle:** requests start `REQUESTED`; technician assignment can set `ASSIGNED`; the survey desk permits `REQUESTED/ASSIGNED → SCHEDULED` or cancellation, and `SCHEDULED → CANCELLED`; the assigned technician can advance `SCHEDULED/ASSIGNED → IN_PROGRESS → COMPLETED`. Completion requires a customer-facing summary and a warranty status. Tracking maps `ASSIGNED` to public `SCHEDULED`, and gives distinct survey milestones.
- `User` can have customer and assigned-survey relations; `SiteSurveyBooking` relates to both customer and assigned technician. Deleting a linked user sets these optional references to null. `AdminAuditLog` keeps an actor relation with deletion restricted.
- There is **no** `PaymentTransaction`, standalone `CaseStudy`, `WarrantyCertificate`, `ContactInquiry`, or distinct installation-job model. Case studies are `InstallationCaseStudy`; payment references/status are stored on `Order`; refunds have a dedicated ledger; survey warranty status/summary are fields on `SiteSurveyBooking`.

### Migration and seed state in source

`prisma/migrations/` contains the initial schema and migrations for user phone, product specifications, site settings/branding, site-survey booking and coordinate provenance, checkout payments, case-study enrichment/editor fields, order paid time, field completion details, `BlogPost`, `Refund`, `Quote`, custom staff roles, two-step refund approval, configurable tax support, and commercial identity/receipt numbering. Run `npx prisma migrate status` against each deployment to verify its own state before rollout.

`prisma/seed.ts` aborts in production unless `ALLOW_PRODUCTION_SEED=true` and requires `SEED_USER_PASSWORD`. It upserts five demo role accounts, hashes their password using Better Auth, sets demo site settings, 13 example products, four solar kits, three case studies, three published solar knowledge articles, one paid M-Pesa sample order, one pending-cash sample order, and two sample surveys. Seed email addresses use the reserved `.test` domain. Seed contact/payment/licensing values are blank unless explicitly configured; replace demo branding and service-area data before production. The override flag is not for normal deployment.

## 3. Implemented Routes, Portals & API Endpoints

### Storefront and public pages

| Route | Current implementation |
|---|---|
| `/` | Storefront landing page and featured catalog/service content. |
| `/calculator` | Server-loads active products/kits and site settings; client-side solar sizing, BOM/kit matching, cart and survey handoff. |
| `/shop`, `/shop/[slug]` | Active product catalog and product detail. |
| `/kits`, `/kits/[slug]` | Active pre-built kits and details. |
| `/services` | Service information. |
| `/projects`, `/projects/[slug]` | Public `InstallationCaseStudy` list/detail. |
| `/blog` | Queries published, non-deleted `BlogPost` records in `publishedAt` descending order; provides category filters and retains a solar FAQ section. |
| `/blog/[slug]` | Renders only published, non-deleted posts with a publication date; missing, draft, or archived posts call `notFound()`. Content supports legacy plain text/Markdown and allowlisted rich formatting rendered as React elements; it is never injected as raw HTML. |
| `/track` | Public order/survey lookup by reference and normalized Kenyan phone. |
| `/book-survey` | Public survey booking form; optionally pre-fills a signed-in active user and calculator/kit query data. |
| `/cart` | Interactive localStorage cart summary with quantity controls, remove/clear actions, checkout, and continue-shopping links. |
| `/checkout` | Client cart checkout; account sign-in is optional. |
| `/financing` | Public financing/payment and warranty guidance. |
| `/privacy`, `/terms`, `/cookies` | Dynamic-brand privacy, Kenya data-handling, sales/service/warranty, cookie, browser-storage, and survey-location disclosures. Review legal wording against the operating entity and deployed providers before launch. |
| `/orders/[orderNumber]/receipt` | On-screen/printable proforma invoice or payment receipt, with owner, short-lived token, or active staff authorization. |
| `/quotes/[quoteNumber]/document` | Branded quote document with A4 browser print/save-as-PDF; active Level 2+ staff, the linked active customer for non-draft quotes, or a valid seven-day HMAC share token may view it. |
| `/login`, `/register` | Authentication forms. |
| `/uploads/brand/[filename]` | Public GET handler for validated local brand-logo files. |

Cart state is shared by the client-side provider/drawer and `/cart` page.

### Authentication and customer portal

- `/account`: active signed-in account. Customer can edit their own name/normalized phone and change their password; password changes revoke other sessions. Staff profile is read-only and staff self-service password change is not currently supported; an eligible Super Admin can reset a lower-ranked staff account, which revokes its sessions. Email, role, and active state are not customer-editable. The current `User` model has no saved county/address fields.
- `/dashboard/customer`: exact customer-role portal; reads orders, surveys, and `SENT`/`ACCEPTED`/`CONVERTED` quotes using the signed-in `customerId` only, with progress and customer-safe completion/warranty fields. Customer quote cards link to their owner-scoped printable quote documents. Staff are redirected to `/account`.
- `/portal`: authenticated redirect hub to `/dashboard/customer` for customers or `/admin` for staff. It is not a separate portal implementation.
- `/forgot-password`, `/reset-password`: public customer self-service recovery pages. Staff and inactive accounts receive the same generic request confirmation but never receive reset tokens/email; existing blocked accounts produce `STAFF_SELF_RESET_BLOCKED` audit events. Reset tokens are hashed in `Verification`, single-use, expire after 30 minutes, and re-check active customer role during redemption. Successful resets hash via Better Auth and revoke all sessions.

### Admin and field portals

Every `/admin/**` route is additionally protected by `app/admin/layout.tsx` at Level 1 or higher.

| Route | Minimum role | Current scope |
|---|---|---|
| `/admin` | `TECHNICIAN` | Role-scoped operational overview; technicians see assigned work. |
| `/admin/sops` | `TECHNICIAN` | Internal role-filtered staff SOP and launch runbook with quick links limited to the actor's available capabilities and browser-print support. |
| `/admin/field` | `TECHNICIAN` | Field dispatch; technician reads are assignment-scoped. |
| `/admin/orders` | `SALES_AGENT` | Order review, fulfillment, unpaid cancellation, and eligible payment actions; paid cancellation and refund recording are Level 3+. |
| `/admin/surveys` | `SALES_AGENT` | Survey desk and technician list; assignment is a Level 3 action. |
| `/admin/quotes` | `SALES_AGENT` | Draft quote creation/editing, sent/accepted workflow, one-time conversion to a pending order, survey prefill, quote email retry, printable document preview, and tokenized WhatsApp share links. Operations-level service and installation pricing remains role-gated. |
| `/admin/catalog` | `OPERATIONS_MANAGER` | Product/kit creation, stock, price, and soft deletion. |
| `/admin/projects` | `OPERATIONS_MANAGER` | Create/update installation case studies. |
| `/admin/blog` | `OPERATIONS_MANAGER` | Create/edit drafts, publish/unpublish, and soft-delete knowledge-hub articles; each mutation is validated and audited transactionally. |
| `/admin/settings` | `OPERATIONS_MANAGER` | Site branding, service coverage and social links; commercial identity and payment display values are editable only by a Super Admin. |
| `/admin/users` | `SALES_AGENT` for customer onboarding; `SUPER_ADMIN` for account administration | Sales Agents and Operations Managers can create customer accounts only; Super Admins can create/manage lower-ranked accounts, define custom job titles/capabilities, and assign active custom roles. Super Admin workspace uses URL-backed Accounts, Custom Roles, and Create Account tabs, account search/status filters, and collapsed per-account management controls. UI cannot create another Super Admin. |
| `/admin/audit` | `SUPER_ADMIN` | Filterable audit log, latest 200 rows. |

There are no `/admin/case-studies`, `/admin/staff`, or `/admin/audit-logs` routes; use the actual paths above.

### API routes

All incoming API payloads are validated with Zod where applicable. Capability-based staff authorization is applied to admin APIs; technician photo uploads additionally require the assigned technician and an active assigned survey. Not every endpoint has a throttle.

| Endpoint | Method(s) | Access, validation, and throttling |
|---|---|---|
| `/api/auth/[...all]` | GET, POST | Better Auth catch-all. Login/sign-up POSTs are routed through the custom wrapper; other Better Auth endpoints use its handler. Successful sign-out clears the custom lifetime cookie. |
| `/api/auth/login` | POST | Alias to Better Auth email sign-in. 8 requests per 15 minutes; supports `rememberMe`. |
| `/api/auth/register` | POST | Alias to Better Auth email sign-up. 5 requests per hour; phone is a required Better Auth additional field. |
| `/api/auth/renew` | POST | Requires an active persisted session and session cookie; 12 per hour; renews the session cookie/lifetime. |
| `/api/password/forgot` | POST | Public strict email schema; 5 per 15 minutes. Returns the same success message for unknown, staff, inactive, and eligible customer addresses. Only active `CUSTOMER` accounts get a 30-minute hashed one-time token; blocked existing accounts are audited. Sends via Resend when configured, otherwise prints a reset link only outside production. |
| `/api/password/reset` | POST | Public strict token/password schema; 10 per 15 minutes. Rechecks token expiry, `role === CUSTOMER`, and `isActive === true` in the transaction; updates the Better Auth credential hash and revokes sessions atomically. |
| `/api/orders/checkout` | POST | Guest or active signed-in customer. Strict Zod schema; 1–50 lines, quantity 1–99, contact/address/payment fields; re-reads current catalog/prices/stock. M-Pesa requests: 5 per 15 minutes; cash requests: 10 per 15 minutes. |
| `/api/mpesa/stkpush` | POST | Thin alias to `/api/orders/checkout`; uses the same validation, optional session, and M-Pesa throttling. |
| `/api/orders/[id]/status` | GET | 360 requests per 15 minutes per client IP; bearer checkout token only; validates token shape and verifies its SHA-256 hash in constant time. The allowance supports normal 2.5-second payment polling. |
| `/api/payments/mpesa/callback` | POST | 300 requests per 10 minutes per client IP. In production requires `MPESA_CALLBACK_SECRET` and a matching `x-mpesa-callback-secret` header or `callbackSecret` URL parameter; missing production configuration returns 503 and a mismatch returns 401 before body parsing or mutation. Local/sandbox can omit the secret for testing, but should use a secret when reachable outside localhost. Retains the 16 KiB body cap, Zod validation, amount/receipt checks, and idempotent transactional order/stock update. No Safaricom request signature or source-IP allowlist is implemented. |
| `/api/surveys/book` | POST | Public/guest booking with optional active session. Zod validates contact, all fields, Kenyan date/county/property/roof, sizing and coordinate provenance; 5 per hour. |
| `/api/track` | POST | Public strict schema for `ORDER`/`SURVEY`, reference and Kenyan phone; 10 per 10 minutes, dynamic/no-store. Does not return private technician notes, exact address, exact coordinates, or staff identity. |
| `/api/admin/field/[id]/photos` | POST | Requires the `dispatch` capability and `TECHNICIAN` base role, and only the assigned technician may upload to their active survey; 20 per hour. One JPEG/PNG/WebP photo, content-signature checked, maximum 8 MiB each and 10 per survey; uploads to Cloudinary. |
| `/api/admin/upload/logo` | POST | Requires the `settings` capability; 10 requests per hour per client IP. Multipart upload of exactly one PNG/JPEG/WebP/SVG image, content checked, max 2 MiB. Audit record required. Writes under `public/uploads/brand`. |

### Server actions

All listed action modules use `"use server"`, obtain actor identity through server-side role or capability guards, and Zod-validate submitted fields. Admin Level 2+ writes use `writeAuditLog()` in the same Prisma transaction as the mutation, except where the action is a Level 1 technician write.

| Module | Exports and guard | Implemented work |
|---|---|---|
| `app/account/actions.ts` | `updateOwnProfileAction`, `changeOwnPasswordAction`; customer role only (explicitly rejects staff) | Update own name/phone; Better Auth password change. No role/email/isActive input. |
| `app/admin/actions.ts` | `updateSurveyFieldAction` L1; `updateSurveyDeskAction` L2; `assignSurveyTechnicianAction` L3; `updateOrderFulfillmentAction` L2; `confirmCashOrderAction` L3; `cancelOrderAction` L2/L3 by order state; `requestOrderRefundAction` L3 with Orders and Refunds capabilities; `approveOrderRefundAction` / `rejectOrderRefundAction` L4 | Technician field status/notes/completion fields; survey scheduling/cancel; active technician assignment; paid order dispatch/delivery; cash payment confirmation with receipt; unpaid or eligible paid-order cancellation; two-step refund requests and decisions. Refund requests reserve balance under an order-row lock. Requests/decisions, the approved refunded-total update, and audit entries are transactional. |
| `app/admin/catalog/actions.ts` | `createProductAction`, `adjustProductStockAction`, `updateCatalogPriceAction`, `softDeleteProductAction`, `createSolarKitAction`, `softDeleteSolarKitAction`; L3 | Catalog CRUD limited to create/update/stock/price/archive operations; every mutation audited transactionally. There is no product edit form for arbitrary metadata beyond the implemented create/stock/price/archive actions. |
| `app/admin/projects/actions.ts` | `saveCaseStudyAction`; L3 | Create/update `InstallationCaseStudy`, validate decimal and JSON fields, audit before/after snapshots. No delete action is present. |
| `app/admin/quotes/actions.ts` | `saveDraftQuoteAction`, `markQuoteSentAction`, `resendQuoteEmailAction`, `markQuoteAcceptedAction`, `convertAcceptedQuoteAction`; L2+ | Validates draft data and catalog prices, logs quote lifecycle changes, enforces Operations-level custom pricing, sends/audits quote-email attempts, and converts accepted quotes once into pending-cash or pending-payment orders inside a transaction. |
| `app/admin/settings/actions.ts` | `updateSiteSettingsAction`; L3 | Validate and upsert singleton settings; audit before/after snapshots transactionally. |
| `app/admin/users/actions.ts` | `createManagedUserAction`, `saveCustomRoleAction`, `updateUserRole`, `toggleUserActiveStatus`, `resetStaffPassword`; L2+ for customer creation, L4 for staff creation and role management | Normalize email and Kenyan phone, validate strong initial passwords, create users and Better Auth credentials transactionally, reject duplicate email, and audit mutations. Sales Agents and higher can create customers; only Super Admins can create lower-ranked staff or define/assign custom roles. UI cannot create `SUPER_ADMIN`. Role edits update assigned users' base tier, revoke their sessions, and audit the actual revocation count. Existing role/status/reset operations retain strict lower-rank peer protection and active-Super-Admin checks. |

## 4. End-to-End Business Workflows & Recent Updates

### Calculator, BOM, kits, cart, and survey handoff

1. `/calculator` loads non-deleted catalog products and kits and serializes Prisma decimal prices with `Number()` for the client. `getSiteSettings()` supplies current service coverage to the calculator.
2. `lib/solar-calculator.ts` models appliance loads or monthly-bill estimates, surge, hybrid/off-grid/grid-tie architecture, battery autonomy, and PV sizing. PV sizing includes 78% system efficiency and recharge/weather margin; catalog matching checks rated inverter capacity/architecture/bus voltage, usable battery capacity, panel wattage, and BOS (mounting, cable, MC4, protection). Missing/out-of-stock/custom items are surfaced; only eligible in-stock catalog items are added to cart.
3. Calculator kit matching compares active catalog kits and displayed system metrics. A matched kit can preselect the booking kit. A custom calculator design keeps its sizing/notes and defaults to no guessed kit.
4. Cart state is browser localStorage (`tog_solar_cart_v1`) managed by `CartProvider`. Cart prices and quantities are for display only: the checkout API resolves live product/kit records, prices, kit component snapshots, and stock again.

### Checkout, payment, stock, receipts, and warranty

1. `/checkout` accepts optional account-prefilled contact details, checks cart state, and submits a strict order request. Checkout creates order/items in a Prisma transaction and stores a hash of a random checkout token. The raw token is returned to the browser.
2. Cash orders start `PENDING_CASH`; M-Pesa orders start `PENDING_PAYMENT`. M-Pesa is an STK Push flow; the client polls the bearer-token status endpoint every 2.5 seconds until paid/cancelled. Daraja callback updates order/payment reference and decrements product/kit component stock inside one transaction through `lib/mpesa-payment.ts`; a conditional pending-order claim and unique receipt check prevent duplicate stock decrements.
3. Level 3+ staff confirm cash with a required receipt/reference; order update, stock decrement, and audit write share a transaction. Sales can advance paid orders through dispatch/delivery.
4. Notifications run after persistence for order creation and payment confirmation. Email/SMS failures are logged and do not roll back the committed business operation.
5. Sales Agents may cancel `PENDING_CASH`/`PENDING_PAYMENT` orders. Operations Managers/Super Admins may cancel paid orders only before delivery. A conditional status claim prevents duplicate cancellation; previously paid orders restore direct-product and kit-snapshot stock within the same transaction and set `cancelledAfterPayment`.
6. An L3 Operations Manager with both Orders and Refunds capabilities requests a refund on a `PAID` order. The amount, method, finance request reference, reason, requester, and request time are stored as `PENDING_APPROVAL`. The order row is locked while the balance is checked against approved and pending refunds, preventing concurrent requests from exceeding the paid total.
7. An independent L4 Super Admin approves or rejects the pending request; a requester cannot review their own request. Approval sets `approvedById`/`approvedAt`, recomputes `Order.refundedTotal` from approved refund rows, and writes an audit entry including requester and approver in one transaction. Rejection requires a reason, writes an audit entry, and releases the reservation.
8. The actual M-Pesa B2C/reversal or cash payout is external and must happen only after L4 approval. The application does not execute the payout; retain actual payout evidence in the approved internal finance process. The finance request reference is not proof of payout. Approved refunds appear in the admin ledger and customer receipt.
9. `/orders/[orderNumber]/receipt` renders an on-screen printable proforma invoice or payment receipt; 15-minute signed token links are available from tracking, while owners and active Level 2+ staff can also view. `app/globals.css` isolates A4 print output. This is browser-printable HTML, not a generated/downloadable PDF service.
10. Warranty status and completion summary are recorded on a completed survey. There is no separate warranty-certificate model or certificate route.

**Stock caveat:** Checkout and quote conversion check stock but do not reserve it while an order is pending. Actual decrements are conditional and non-negative in the payment transaction. Concurrent pending orders can therefore compete for the same stock at confirmation; a failed stock decrement needs operational reconciliation, especially if M-Pesa has already charged the customer. Paid-order cancellation restores stock, but refund approval does not restore stock or issue a Safaricom reversal/move money automatically. The actual payout is a separate manual operation after L4 approval.

### Site survey lifecycle, dispatch, and public tracking

1. `/book-survey` collects customer/contact, preferred date, system sizing, optional kit, property/roof and site coordinates. The page accepts calculator handoff parameters and uses the Kenyan-county list in `lib/site-surveys.ts`. The booking API enforces dates from today onward, excludes Sundays, validates Kenya coordinate bounds and requires a complete/consistent GPS or map-pin provenance pair.
2. County/town search uses browser-side Nominatim. Search only centers the map; the customer must explicitly pin the exact site or use browser GPS to save coordinates. Coordinates/provenance are stored in `SiteSurveyBooking`.
3. Operations staff assign an active technician with `TechnicianAssignmentSelect`; request status moves to `ASSIGNED`. The survey desk can schedule/cancel allowed transitions. The schema stores a preferred date but no per-booking time-window field; notification time-window text uses configured operating hours.
4. Assigned technicians see only assigned jobs in Field Dispatch and can move work `SCHEDULED/ASSIGNED → IN_PROGRESS → COMPLETED`. Completion requires a customer-safe summary and warranty status. Technician notes are private fields and are not selected by customer dashboard/tracking reads.
5. Inspection photos go to Cloudinary; URLs are stored on the booking. Survey booking/assignment notifications include `/track` and optionally a WhatsApp support link.
6. `/api/track` requires the reference and matching customer phone. Order and survey states use separate milestone builders/labels. Survey Step 3 is “Site assessment in progress”; Step 4 is “Survey completed.” Completed public responses can include customer completion summary and applicable warranty status, never technician notes or exact location data.
7. Tracking is limited to 10 attempts per IP per 10-minute window. The rate-limit store is process-local; see operational limitations below.

### Custom engineering quotes

1. Sales Agents and higher roles open `/admin/quotes`; an eligible `IN_PROGRESS` or `COMPLETED` survey can prefill the customer, location, sizing, and customer-facing completion summary from `/admin/surveys`.
2. Quote drafts store validated line items in `Quote.itemsJson`. Product lines are priced from active catalog SKUs in the server action. The automatic installation fee is 10% of the product subtotal (rounded to cents); manual service and installation pricing is limited server-side to Operations Managers/Super Admins, including for custom roles granted quote-module access.
3. Staff save/edit drafts, record `SENT`, and record acceptance. Expired sent quotes are moved to `EXPIRED` and audited. Quote status writes include `AdminAuditLog` in the same transaction.
4. An accepted, unexpired quote can be converted once. Conversion checks live product availability and whole-KES totals for M-Pesa, then commits the order/service lines, `Quote.CONVERTED` link, and quote/order audit entries together. Cash conversion creates `PENDING_CASH`. M-Pesa conversion sends an STK Push after persistence and records its checkout reference; if initiation fails, the action attempts to cancel the order and reopen the quote. Product stock is decremented later on payment confirmation, not at conversion, and is not reserved.
5. Marking a draft `SENT` dispatches a Resend email with the KES total, validity date, and a private document URL. Each delivery attempt (including skipped/failed attempts) is recorded in `AdminAuditLog`; `/admin/quotes` also offers an audited resend action for `SENT` and `ACCEPTED` quotes.
6. `/quotes/[quoteNumber]/document` renders the branded quote with customer/location details, line items, subtotal, installation fee, total, customer notes, and site-settings contact/payment/EPRA details. It is browser-printable/save-as-PDF HTML with the shared isolated A4 print rules; no binary PDF is generated or attached.
7. Active Level 2+ staff can view quote documents, an active matching customer can view their linked non-draft quote, and a guest can use a signed HMAC share token tied to the quote ID. Share tokens use `BETTER_AUTH_SECRET`, expire after seven days, and are included in email and WhatsApp links. Staff can open/print the document and create a prefilled WhatsApp share link from `/admin/quotes`; customer quote cards include a direct owner-scoped document link.
8. Customers see only their linked `SENT`, `ACCEPTED`, and `CONVERTED` quotes on `/dashboard/customer`; converted quotes also link to their order receipt.

### Password recovery and staff credential control

1. Customer recovery starts at `/forgot-password`; `/api/password/forgot` rate-limits requests and returns a non-enumerating response. Only an active `CUSTOMER` receives a random token whose SHA-256 digest and user ID are stored in the shared `Verification` table for 30 minutes.
2. The email link is sent through Resend when configured. Without `RESEND_API_KEY`, non-production logs a development-only reset link; production logs a configuration warning without exposing the token. Delivery failures do not reveal account existence in the API response.
3. `/api/password/reset` consumes a matching, unexpired token exactly once, rechecks active customer role inside the transaction, updates the Better Auth credential password hash, and deletes all sessions and remaining reset tokens.
4. Staff cannot use customer self-service. Existing blocked reset attempts write `STAFF_SELF_RESET_BLOCKED`. A Super Admin can set a new staff password from `/admin/users` only for a strictly lower-ranked different staff member; `STAFF_PASSWORD_RESET`, credential update, and session revocation share one transaction.
5. `/admin/users` also provides scoped account onboarding. Sales Agents and Operations Managers can create customer accounts only; Super Admins can create customers and lower-ranked staff accounts. Initial passwords must be shared separately through a secure channel.

## 5. Security, Privacy, Error Handling & Operational Guardrails

- **Authorization:** Use `requireRoleLevel()` for rank-sensitive operations and `requireAdminCapability()` / `requirePageCapability()` for capability-gated admin modules; page gates should use the corresponding page helper. Verify `isActive`, customer ownership, and technician assignment on every relevant server operation; do not trust browser-supplied actor/owner/role fields. Super Admin-only account/custom-role management and explicitly rank-sensitive payment/quote actions must retain their stricter rank checks. Quote document access is limited to active Level 2+ staff, the linked active customer, or a valid expiring server-signed share token. Self-service password recovery is only for active customers; staff credential resets require a different, lower-ranked staff target and a Level 4 actor.
- **Custom staff roles:** `CustomRole.baseRole` remains the assigned user's authority rank; its validated capability map controls the nine admin modules. Resolve permissions server-side through `getAdminCapabilitiesForUser()` and use the same capability guard for pages, actions, APIs, and navigation. Null custom roles use built-in defaults; inactive or tier-mismatched custom roles deny module access; `SUPER_ADMIN` always has all capabilities. Preserve additional ownership, assignment, and rank-specific checks inside a module.
- **Auditing:** `writeAuditLog()` writes actor, role, action, resource, ID, JSON details, and timestamp. Keep Level 2+ audit writes in the protected Prisma transaction; audit failure must abort the mutation. Do not write secrets into metadata.
- **Sessions/passwords:** Better Auth handles credential hashing and sessions. App cookies are HTTP-only and production-secure. Verify against the persisted active user/session, not client state.
- **Input and financial data:** Zod-validate server-boundary input; normalize Kenyan phone numbers to `2547...`/`2541...`; keep persisted money as Prisma Decimal and convert only at client/API serialization boundaries. M-Pesa callbacks check order linkage, amount, and unique receipt state.
- **Tracking privacy:** Public lookup matches both reference and phone; do not expose internal technician notes, staff names, full address, or exact GPS coordinates. Completion text is separately customer-facing and must not contain internal notes.
- **Uploads:** Technician inspection media is MIME- and file-signature-validated before Cloudinary storage; no technician photos/datasheets are saved to local `public/`. Brand-logo upload is a documented exception: it currently writes a validated image to local `public/uploads/brand`; use durable storage or move it to object storage for ephemeral/multi-host deployments. Inspection photo URLs are Cloudinary delivery URLs; they are not served through an authenticated media proxy.
- **Rate limiting:** `lib/rate-limit.ts` stores counters in an in-process `globalThis` Map and keys from `X-Real-IP`, then the first `X-Forwarded-For` value. Current limits include login (8/15m), registration (5/hour), renewal (12/hour), M-Pesa checkout (5/15m), cash checkout (10/15m), checkout polling (360/15m), M-Pesa callback (300/10m), survey booking (5/hour), tracking (10/10m), technician photos (20/hour), and logo uploads (10/hour). The reverse proxy must overwrite forwarding headers. This limiter is not shared across instances/processes and is not sufficient as a distributed edge control.
- **Headers:** `next.config.ts` applies `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and a `Permissions-Policy`; HSTS is only added in production. No global Content-Security-Policy is configured. Logo response has a route-specific restrictive CSP.
- **Consent:** `CookieConsentBanner` saves “essential”/“all” for 180 days in a cookie and localStorage. The current app does not load advertising or analytics tags; both choices currently result in the same app cookie behavior. This banner is not a substitute for a reviewed privacy notice/KDPA data-processing assessment.
- **Errors:** `app/not-found.tsx` and `app/forbidden.tsx` use `getSiteSettingsOrDefault()` so database or settings failures fall back to centralized defaults. `app/error.tsx`, `app/global-error.tsx`, and scoped `app/admin/error.tsx`, `app/dashboard/error.tsx`, `app/dashboard/customer/error.tsx`, and `app/portal/error.tsx` do not expose raw error messages; only a validated digest may be displayed. Global fallback renders its own HTML/body without depending on the root layout or global styles.
- **Provider secrets:** Keep database, Better Auth, Daraja, Cloudinary, Resend, and Africa's Talking credentials server-side. Never expose secret values, raw provider payloads, or raw tokens to clients/logs. The explicit non-production fallback may log a complete, short-lived customer-facing reset or quote URL only when its email provider is unconfigured; never use that fallback in production.

## 6. Known Gaps, Placeholders, Technical Debt & Recommended Enhancements

These are implementation gaps, not completed features:

1. **Production configuration:** Replace the seed and centralized fallback branding/contact/payment/EPRA placeholders using real approved `SiteSettings`. `.env.example` has blank credentials/placeholders; live DB/Daraja/Cloudinary/email/SMS configuration was not verified in this audit. Never treat seed Paybill/EPRA/contact values as production data.
2. **Customer-facing content routes:** `/blog` and `/blog/[slug]` use the `BlogPost` database model, with `/admin/blog` CRUD and three seed articles. The editor stores sanitized, allowlisted rich-text HTML while remaining compatible with existing plain-text/Markdown articles; it accepts HTTPS cover-image URLs with descriptive alt text, shows a content-aware reading-time estimate, and offers starter outlines and non-blocking CTA/excerpt/image prompts. Public article pages show reading time and a category-aware next step. Cover images are linked by HTTPS URL rather than uploaded. Privacy/terms/cookie pages now exist, but their legal wording should be reviewed against the final data-controller entity, contracts, retention schedule, and deployed processors. A browser-printable warranty certificate and separate legal-content CMS are not present.
3. **Admin coverage:** Case-study editor is `/admin/projects` and has create/update but no delete. There is no formal large-quote approval tier/threshold, standalone sales-inquiry CRUD, financial revenue report route, or `/admin/case-studies`/`staff`/`audit-logs` aliases.
4. **Payments and records:** No C2B/Paybill endpoint, separate payment transaction ledger, automated refund/reversal integration, or provider-side refund execution is implemented. Manual cancellation and refund ledger actions exist, but recording a refund does not transfer funds. Production M-Pesa callbacks require the configured shared `MPESA_CALLBACK_SECRET` (header or URL query) and are IP-rate-limited; local/sandbox can omit the secret for testing. There is still no Safaricom request signature or source-IP allowlist in the handler. If the provider requires the secret in the callback URL, redact that query value from reverse-proxy/access logs. A request timeout during STK initiation can leave provider acceptance uncertain; verify Daraja/handset activity before retrying a quote conversion. Test the production callback path with Safaricom before launch.
5. **Quote and warranty documents:** Quote documents are printable in-browser and can be saved as PDF by the customer/staff; there is no binary PDF generation service or PDF attachment. Quote email is sent only when Resend is configured; non-production without `RESEND_API_KEY` logs a development-only signed link, while production records a skipped attempt. Set `NEXT_PUBLIC_APP_URL` (or `BETTER_AUTH_URL`) to the deployed HTTPS origin for correct document links. There is no separate warranty certificate record/rendering flow.
6. **Notifications:** Email/SMS are optional and require configuration. Quote email is attempted when a quote is marked sent and can be retried from the quote desk; each attempt is audited. WhatsApp is a prefilled `wa.me` link only. Other current triggers cover order creation, payment confirmation, survey booking, and technician assignment; dispatch/delivery, survey rescheduling, field start/completion, cancellations, and other status changes do not each trigger a notification. Provider credentials and live delivery were not tested.
7. **Survey coverage/scheduling:** The booking API validates against a static full Kenya county enum, not the current `SiteSettings.serviceCounties` coverage. The booking stores a preferred date but not a specific time window; notification time window is the general operating-hours setting. Review these if business policy requires limiting bookings to active service areas or scheduling a slot.
8. **Operational storage and limits:** Brand logos are local filesystem files; ephemeral hosts need a persistent volume or object storage. Cloudinary inspection-photo URLs are direct delivery URLs. In-memory request throttles do not coordinate across multiple app instances; move to a shared store/edge limiter before horizontal scaling. Configure the reverse proxy to replace client-supplied forwarding headers so IP-based limits cannot be trivially spoofed.
9. **Quality gates:** `npm test` uses Node's built-in test runner with the existing `tsx` dependency. The focused tests in `tests/` cover role and managed-account creation boundaries, Kenyan phone normalization, password-reset policy, blog publication filtering and Level 3 access, survey/order public status milestones, survey response privacy and warranty omission, M-Pesa amount matching and idempotent transactional stock logic, cancellation/stock-restoration and refund-cap policies, quote conversion and quote-document signed-token/owner/staff access, rate-limit response headers, callback secret gates, safe error-digest filtering, and site-settings validation/fallback behavior. Tests use pure helpers and an in-memory transaction double; they do not call Safaricom, Cloudinary, Resend, Africa's Talking, or a live database. Full DB-backed route/action, migration, email-delivery, and provider integration tests remain to be added.
10. **Deployment state:** `DEPLOYMENT.md` provides environment, backup/restore, migration, run, reverse-proxy, and smoke-test guidance. The configured local `solar_db` reported all 17 migrations applied during this audit; this does not establish the state of any production database. Live provider credentials, production callback delivery, and backup restoration were not tested.

### Pre-production cutover checklist

- [ ] Set canonical HTTPS `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL`; configure strong production-only database/auth secrets, Daraja credentials and callback secret, plus Resend, Cloudinary, and SMS credentials if those channels are used. Confirm secrets are absent from client bundles and logs.
- [ ] Back up the production MySQL database and verify the backup can be restored before migration.
- [ ] Run `npx prisma migrate status` against the production database, review the pending migration set, then apply with `npx prisma migrate deploy` and generate the Prisma Client. Verify schema status afterward.
- [ ] In staging only, verify the seed workflow with a temporary `SEED_USER_PASSWORD` and check its demo users/catalog/surveys; do not enable `ALLOW_PRODUCTION_SEED` or seed production.
- [ ] Do not seed production. Verify the operational Super Admin is active, rotate any initial/temporary password, and replace demo `SiteSettings` branding/contact/payment/EPRA/service-area values.
- [ ] Test M-Pesa STK Push including quote-derived orders, callback authorization, duplicate callbacks and amount mismatch; cash confirmation; stock shortage and cancellation restoration; concurrent refund balance reservation, L2/L3/L4 refund authorization, self-review protection, approval/rejection audit entries, and external payout only after approval; quote conversion/document access/token expiry/email; customer ownership; and public order/survey tracking in a production-like environment.
- [ ] Confirm HTTPS and reverse-proxy IP headers, callback-query redaction if applicable, persistent logo storage, shared rate limiting for multiple instances, and monitoring/backup alerts.
- [ ] Run `npm test`, `npx tsc --noEmit`, and `npm run build`; obtain legal review of privacy, cookie, sales, and warranty wording.

## 7. Coding Conventions & Verification Commands

### Rules for future changes

- Follow the installed Next.js 16 documentation under `node_modules/next/dist/docs/` before changing App Router conventions. Await `params`, `searchParams`, `cookies()`, and `headers()` where required by the installed version.
- Use strict TypeScript, no `any`, and `unknown` plus validation for caught errors. Validate untrusted route, action, form, callback, and provider data with Zod. Do not silently turn unexpected failures into success-shaped responses.
- Use Server Components by default. Keep Prisma, auth, RBAC, Daraja, and provider credentials in server-only modules. Keep Client Components small and pass only serialized fields they need.
- Centralize role rank in `lib/roles.ts` / `lib/rbac.ts`; enforce active status, record ownership and assignment scope server-side. Keep sales prices read-only and technicians limited to assigned jobs.
- Keep custom-role capabilities centralized in `lib/roles.ts` / `lib/rbac.ts`; never treat client-supplied capability flags as authorization. Super Admin role-builder mutations and their audit records must be transactional, and role changes revoke assigned staff sessions.
- Keep all Level 2+ writes audited in the same Prisma transaction. Treat audit failure as mutation failure.
- Store KES in Prisma Decimal columns. Keep calculations authoritative in Decimal; convert Prisma Decimal with `Number()` only at client/API boundaries.
- Use `lib/tax.ts` for server-authoritative per-line tax calculations and saved tax snapshots. Keep VAT disabled by default; enabling it requires a company KRA PIN and an explicit inclusive/exclusive pricing mode. Never infer tax compliance or eTIMS invoice issuance from the storefront receipt.
- Use dynamic branding/contact/payment/service settings from `getSiteSettings()` and keep fallback content centralized in `lib/site-settings.ts`. Seed data is for development only.
- Restrict payments to M-Pesa Daraja and cash. Never add Stripe/card processing or expose Daraja secrets. Keep callbacks idempotent and payment/status/stock writes transactional.
- Send technician media to authorized cloud storage and validate MIME, bytes, size, assignment, and status server-side. Treat local brand-logo upload as an existing deployment exception, not a pattern for new media.
- Use existing Tailwind/shadcn patterns; do not build utility class names dynamically. Keep print documents isolated to A4 with no footer overlap or trailing blank page.
- Keep copy grounded and natural. Do not hardcode organization contact, support, payment, EPRA, or service-coverage values in pages/components; read them from site settings.

### Commands

```sh
# Install from the lockfile
npm ci

# Local development
npm run dev

# Validate/generate Prisma client after schema changes
npx prisma validate
npx prisma generate

# Local schema changes and read-only migration inspection
npx prisma migrate dev --name <descriptive_name>
npx prisma migrate status

# Seed only an intended development database; requires SEED_USER_PASSWORD
npx prisma db seed

# Type and production-build checks
npm test
npx tsc --noEmit
npm run build

# Production rollout (configure env and back up DB first)
npx prisma migrate deploy
npm run build
npm run start
```

`ALLOW_PRODUCTION_SEED=true` bypasses the seed safety guard and is not part of a normal deployment procedure. The test script is `node --conditions=react-server --import tsx --test tests/*.test.ts`; it requires Node and the existing `tsx` dev dependency, but no external services.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
