import type { UserRole } from "@/lib/roles";

export type ReadinessSettings = {
  companyName: string;
  salesPhone: string;
  supportPhone: string;
  supportEmail: string;
  mpesaPaybillOrTill: string;
  companyKraPin: string | null;
  epraLicenseNumber: string;
  vatEnabled: boolean;
  vatPricingMode: string;
  standardVatRateBps: number;
};

export type ReadinessCheck = {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
};

export type ReadinessSnapshot = {
  checkedAt: string;
  checks: ReadinessCheck[];
};

export type ReadinessDrill = {
  id: string;
  role: string;
  title: string;
  objective: string;
};

export const REQUIRED_READINESS_DRILLS: readonly ReadinessDrill[] = [
  {
    id: "l1-field-handover",
    role: "L1 Technician",
    title: "Assigned site work and installation handover",
    objective:
      "Update only assigned survey work, record inspection evidence, and hand off inverter/battery/panel serials and commissioning details to the authorized order desk.",
  },
  {
    id: "l2-quote-payment",
    role: "L2 Sales",
    title: "Quote conversion and STK reconciliation",
    objective:
      "Convert an accepted quote once, explain that stock is not reserved, and reconcile an STK timeout against the order before any retry.",
  },
  {
    id: "l2-customer-privacy",
    role: "L2 Sales",
    title: "Customer data-rights request",
    objective:
      "Respond to a customer export/anonymization request using the account workflow, verify ownership, and escalate while preserving statutory financial records.",
  },
  {
    id: "l3-finance-request",
    role: "L3 Operations / Finance",
    title: "Refund request and balance reservation",
    objective:
      "Submit a reason-coded refund request against a paid order, confirm pending funds are reserved, and do not initiate an external payout.",
  },
  {
    id: "l4-refund-review",
    role: "L4 Super Admin",
    title: "Independent refund review and eTIMS credit note",
    objective:
      "Reject self-approval, approve/reject as a distinct L4 reviewer, execute an external payout only after approval, then record the issued credit-note reference.",
  },
  {
    id: "l4-launch-incident",
    role: "L4 Super Admin",
    title: "Production incident and cutover escalation",
    objective:
      "Use the cutover runbook to verify Resend sender-domain SPF/DKIM/DMARC and a test delivery, then check callback authorization, duplicate-payment idempotency, backups, audit evidence, and escalation contacts without exposing secrets.",
  },
] as const;

const PLACEHOLDER_PATTERN =
  /\b(?:placeholder|example|sample|dummy|test|todo|your(?:\s+\w+){0,3}|xxx+|000{3,}|111{3,})\b/i;

function isConfigured(value: string | null | undefined): boolean {
  return Boolean(value?.trim()) && !PLACEHOLDER_PATTERN.test(value ?? "");
}

function isKenyanPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return (
    !PLACEHOLDER_PATTERN.test(value) &&
    !/(?:0{5,}|1{5,})/.test(digits) &&
    ((digits.length === 10 && /^0[17]\d{8}$/.test(digits)) ||
      (digits.length === 12 && /^254[17]\d{8}$/.test(digits)))
  );
}

function isEmail(value: string): boolean {
  return (
    isConfigured(value) &&
    !/@(?:example\.(?:com|org|net)|test|invalid)$/i.test(value.trim()) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  );
}

function check(
  id: string,
  label: string,
  passed: boolean,
  detail: string,
): ReadinessCheck {
  return { id, label, passed, detail };
}

export function evaluateGoLiveReadiness(input: {
  settings: ReadinessSettings | null;
  activeSuperAdminCount: number;
  latestAuditAt: Date | null;
  emailDeliveryConfigured: boolean;
  checkedAt?: Date;
}): ReadinessSnapshot {
  const checkedAt = input.checkedAt ?? new Date();
  const settings = input.settings;
  const latestAuditAgeMs = input.latestAuditAt
    ? checkedAt.getTime() - input.latestAuditAt.getTime()
    : Number.POSITIVE_INFINITY;
  const latestAuditIsRecent =
    latestAuditAgeMs >= 0 && latestAuditAgeMs <= 30 * 24 * 60 * 60 * 1000;
  const kraPinValid =
    isConfigured(settings?.companyKraPin) &&
    /^[A-Z]\d{9}[A-Z]$/i.test(settings?.companyKraPin?.trim() ?? "");
  const vatValid =
    settings?.vatEnabled === false ||
    (settings?.vatEnabled === true &&
      kraPinValid &&
      settings.vatPricingMode !== "UNCONFIGURED" &&
      Number.isInteger(settings.standardVatRateBps) &&
      settings.standardVatRateBps > 0);

  const checks = [
    check(
      "commercial-identity",
      "Commercial identity and customer contact",
      Boolean(
        settings &&
          isConfigured(settings.companyName) &&
          isKenyanPhone(settings.salesPhone) &&
          isKenyanPhone(settings.supportPhone) &&
          isEmail(settings.supportEmail),
      ),
      settings
        ? "Company name, Kenyan sales/support phones, and monitored support email must be configured without placeholders."
        : "Site Settings have not been configured.",
    ),
    check(
      "payment-display",
      "M-Pesa Paybill / Till display",
      isConfigured(settings?.mpesaPaybillOrTill),
      "A verified, customer-approved Paybill/Till and account label must be present in Site Settings.",
    ),
    check(
      "kra-pin",
      "Company KRA PIN",
      kraPinValid,
      "A valid company KRA PIN is required for launch identity and VAT controls.",
    ),
    check(
      "epra-license",
      "EPRA licence",
      isConfigured(settings?.epraLicenseNumber),
      "A current, verified EPRA licence reference must be configured.",
    ),
    check(
      "transactional-email",
      "Transactional email configuration",
      input.emailDeliveryConfigured,
      input.emailDeliveryConfigured
        ? "Resend credentials and a valid sender address are configured; secret values are not displayed."
        : "Configure RESEND_API_KEY and a valid EMAIL_FROM sender in the deployment environment; secret values are never displayed here.",
    ),
    check(
      "vat-configuration",
      "VAT configuration reviewed",
      vatValid,
      settings?.vatEnabled
        ? "VAT is enabled; confirm the KRA PIN, explicit pricing mode, and positive rate."
        : settings
          ? "VAT is disabled and the rate/pricing controls are visible; confirm this matches the approved tax position."
          : "VAT status cannot be verified without Site Settings.",
    ),
    check(
      "active-super-admin",
      "Active L4 Super Admin coverage",
      input.activeSuperAdminCount >= 1,
      `${input.activeSuperAdminCount} active Super Admin account(s) found; at least one is required.`,
    ),
    check(
      "recent-audit",
      "Recent audit log activity",
      latestAuditIsRecent,
      input.latestAuditAt
        ? `Latest audit event: ${input.latestAuditAt.toISOString()}. A log entry within the last 30 days is required.`
        : "No audit entries were found; verify audit writes before sign-off.",
    ),
  ];

  return { checkedAt: checkedAt.toISOString(), checks };
}

export function isEmailDeliveryConfigured(
  apiKey: string | undefined,
  from: string | undefined,
): boolean {
  const sender = from?.trim() ?? "";
  const match =
    /^(?:[^<>]+\s<([^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)>|([^<>\s@]+@[^<>\s@]+\.[^<>\s@]+))$/.exec(
      sender,
    );
  const senderEmail = match?.[1] ?? match?.[2];
  return isConfigured(apiKey) && Boolean(senderEmail && isEmail(senderEmail));
}

export class GoLiveSignOffError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoLiveSignOffError";
  }
}

export function createGoLiveSignOffAuditEntry(input: {
  actorId: string;
  actorRole: UserRole;
  notes: string;
  completedDrillIds: readonly string[];
  readiness: ReadinessSnapshot;
}) {
  if (input.actorRole !== "SUPER_ADMIN") {
    throw new GoLiveSignOffError(
      "Only an active L4 Super Admin can record go-live sign-off.",
    );
  }
  const notes = input.notes.trim();
  if (notes.length < 20 || notes.length > 2000) {
    throw new GoLiveSignOffError(
      "Sign-off notes must contain between 20 and 2,000 characters.",
    );
  }
  if (input.readiness.checks.some((readinessCheck) => !readinessCheck.passed)) {
    throw new GoLiveSignOffError(
      "All live readiness checks must pass before sign-off.",
    );
  }
  const requiredIds = new Set(
    REQUIRED_READINESS_DRILLS.map((drill) => drill.id),
  );
  const completedIds = new Set(input.completedDrillIds);
  if (
    completedIds.size !== requiredIds.size ||
    [...requiredIds].some((id) => !completedIds.has(id))
  ) {
    throw new GoLiveSignOffError(
      "Complete every required role-based operational drill before sign-off.",
    );
  }

  return {
    actorId: input.actorId,
    actorRole: input.actorRole,
    action: "GO_LIVE_READINESS_SIGNED_OFF",
    targetEntity: "GoLiveReadiness",
    targetId: "production",
    metadata: {
      notes,
      checkedAt: input.readiness.checkedAt,
      checks: input.readiness.checks.map(
        ({ id, label, passed, detail }) => ({ id, label, passed, detail }),
      ),
      completedDrillIds: [...REQUIRED_READINESS_DRILLS.map((drill) => drill.id)],
    },
  };
}
