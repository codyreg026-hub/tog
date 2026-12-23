import "server-only";

import { z } from "zod";
import {
  getSiteSettings,
  getSiteSettingsOrDefault,
} from "@/lib/site-settings";
import {
  renderBrandedEmail,
  type EmailTemplateContent,
} from "@/lib/email-template";
import {
  sendResendEmail,
  type EmailDeliveryResult,
} from "@/lib/email-delivery";
import { createOrderReceiptAccessToken } from "@/lib/order-receipt-access";
import { getOrderDocumentPresentation } from "@/lib/order-receipt-policy";

type PaymentMethod = "MPESA" | "CASH";
export type { EmailDeliveryResult } from "@/lib/email-delivery";

type OrderNotificationItem = {
  name: string;
  quantity: number;
  unitPriceKes: string;
  lineTotalKes: string;
};

type NotificationRecipient = {
  name: string;
  email: string;
  phone: string;
};

type OrderCreatedNotification = NotificationRecipient & {
  orderNumber: string;
  paymentMethod: PaymentMethod;
  totalKes: string;
  items: OrderNotificationItem[];
};

type PaymentConfirmedNotification = NotificationRecipient & {
  orderNumber: string;
  paymentMethod: PaymentMethod;
  amountKes: string;
  paymentReference: string;
};

type SurveyNotification = NotificationRecipient & {
  surveyNumber: string;
  preferredDate: string;
  county: string;
  townOrEstate: string;
};

type CustomerPasswordResetNotification = {
  email: string;
  name: string;
  resetUrl: string;
};

type CustomerQuoteNotification = {
  email: string;
  name: string;
  quoteNumber: string;
  totalKes: string;
  validUntil: string;
  documentUrl: string;
};

type OrderStatusNotification = NotificationRecipient & {
  orderNumber: string;
  status: "DISPATCHED" | "DELIVERED";
  receiptUrl: string | null;
};

type RefundNotification = {
  orderNumber: string;
  amountKes: string;
  method: PaymentMethod;
  reference: string;
  reasonCode: string;
  reason: string;
  requestedByName: string;
};

type RefundDecisionNotification = RefundNotification & {
  status: "APPROVED" | "REJECTED";
  rejectionReason: string | null;
  receiptUrl: string | null;
  recipients: Array<{ name: string; email: string }>;
};

type AcceptedQuoteNotification = {
  email: string;
  name: string;
  quoteNumber: string;
  totalKes: string;
  documentUrl: string;
};

type InstallationHandoverNotification = NotificationRecipient & {
  orderNumber: string;
  commissioningStatus: string;
  handedOverAt: string | null;
  warrantyStartAt: string | null;
  warrantyEndAt: string | null;
  warrantyNotes: string | null;
  handoverNotes: string | null;
  equipmentSerials: Array<{ equipmentType: string; serialNumber: string }>;
  receiptUrl: string | null;
};

const smsInputSchema = z
  .object({
    apiKey: z.string().trim().min(1).max(2048),
    username: z.string().trim().min(1).max(191),
    senderId: z.string().trim().max(32),
    to: z.string().regex(/^\+254[17]\d{8}$/),
    message: z.string().min(1).max(1600),
  })
  .strict();

function logNotification(
  level: "info" | "warn",
  details: Record<string, string>,
): void {
  const record = JSON.stringify({
    event: "transactional_notification",
    ...details,
  });
  if (level === "warn") {
    console.warn(record);
  } else {
    console.info(record);
  }
}

function formatKes(amount: string): string {
  const parsed = z.string().regex(/^\d+(?:\.\d{1,2})?$/).safeParse(amount);
  if (!parsed.success) {
    throw new Error("Notification amount must be a decimal KES string.");
  }
  const [whole, fraction = ""] = parsed.data.split(".");
  const groupedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `KES ${groupedWhole}${fraction ? `.${fraction.padEnd(2, "0")}` : ".00"}`;
}

function formatSurveyDate(value: string): string {
  const parsed = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(value);
  if (!parsed.success) {
    throw new Error("Notification survey date must use YYYY-MM-DD.");
  }
  const date = new Date(`${parsed.data}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime())) {
    throw new Error("Notification survey date is invalid.");
  }
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "long",
    timeZone: "Africa/Nairobi",
  }).format(date);
}

function trackLink(): string {
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim();
  if (!appUrl) {
    return "/track";
  }
  try {
    return new URL("/track", appUrl).toString();
  } catch {
    return "/track";
  }
}

function adminOrdersLink(): string {
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim();
  if (!appUrl) {
    return "/admin/orders";
  }
  try {
    return new URL("/admin/orders", appUrl).toString();
  } catch {
    return "/admin/orders";
  }
}

export function createPaymentReceiptEmailUrl(
  orderId: string,
  orderNumber: string,
  status: string,
  receiptNumber: string | null,
): string | null {
  const presentation = getOrderDocumentPresentation(
    status,
    receiptNumber,
    orderNumber,
  );
  if (!presentation || presentation.kind !== "PAYMENT_RECEIPT") {
    return null;
  }
  const configuredOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim();
  if (!configuredOrigin) {
    logNotification("warn", {
      notification: "order_receipt_link",
      channel: "email",
      result: "skipped",
      reason: "application_origin_not_configured",
    });
    return null;
  }
  try {
    const url = new URL(
      `/orders/${encodeURIComponent(orderNumber)}/receipt`,
      configuredOrigin,
    );
    const localHttp =
      process.env.NODE_ENV !== "production" &&
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      (url.protocol !== "https:" && !localHttp) ||
      url.username ||
      url.password
    ) {
      throw new Error("Receipt links require a trusted application origin.");
    }
    url.searchParams.set("access", createOrderReceiptAccessToken(orderId));
    return url.toString();
  } catch (caughtError: unknown) {
    logNotification("warn", {
      notification: "order_receipt_link",
      channel: "email",
      result: "failed",
      error: caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
    return null;
  }
}

function whatsappLink(whatsappNumber: string): string | null {
  const digits = whatsappNumber.replace(/\D/g, "");
  if (!/^254[17]\d{8}$/.test(digits)) {
    return null;
  }
  return `https://wa.me/${digits}`;
}

async function sendEmail(
  eventName: string,
  to: string,
  subject: string,
  content: EmailTemplateContent,
  settings: Awaited<ReturnType<typeof getSiteSettings>>,
): Promise<EmailDeliveryResult> {
  const rendered = renderBrandedEmail(settings, content);
  return sendResendEmail(eventName, {
    to,
    subject,
    ...rendered,
    ...(settings.supportEmail ? { replyTo: settings.supportEmail } : {}),
  });
}

async function sendSms(
  eventName: string,
  phone: string,
  message: string,
): Promise<void> {
  const rawConfig = {
    apiKey: process.env.AFRICASTALKING_API_KEY ?? "",
    username: process.env.AFRICASTALKING_USERNAME ?? "",
    senderId: process.env.AFRICASTALKING_SENDER_ID ?? "",
    to: `+${phone.replace(/\D/g, "")}`,
    message,
  };
  const parsed = smsInputSchema.safeParse(rawConfig);
  if (!parsed.success) {
    logNotification("info", {
      notification: eventName,
      channel: "sms",
      result: "skipped",
      reason: "provider_not_configured_or_recipient_invalid",
    });
    return;
  }

  try {
    const body = new URLSearchParams({
      username: parsed.data.username,
      to: parsed.data.to,
      message: parsed.data.message,
    });
    if (parsed.data.senderId) {
      body.set("from", parsed.data.senderId);
    }
    const response = await fetch(
      "https://api.africastalking.com/version1/messaging",
      {
        method: "POST",
        headers: {
          apiKey: parsed.data.apiKey,
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) {
      logNotification("warn", {
        notification: eventName,
        channel: "sms",
        result: "failed",
        httpStatus: String(response.status),
      });
      return;
    }
    logNotification("info", {
      notification: eventName,
      channel: "sms",
      result: "sent",
    });
  } catch (caughtError: unknown) {
    logNotification("warn", {
      notification: eventName,
      channel: "sms",
      result: "failed",
      error:
        caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
  }
}

async function notifyCustomer(
  eventName: string,
  recipient: NotificationRecipient,
  subject: string,
  message: (settings: Awaited<ReturnType<typeof getSiteSettings>>) => EmailTemplateContent,
): Promise<void> {
  try {
    const settings = await getSiteSettingsOrDefault();
    const content = message(settings);
    const rendered = renderBrandedEmail(settings, content);
    await Promise.all([
      sendEmail(eventName, recipient.email, subject, content, settings),
      sendSms(eventName, recipient.phone, rendered.text),
    ]);
  } catch (caughtError: unknown) {
    logNotification("warn", {
      notification: eventName,
      channel: "dispatch",
      result: "failed",
      error:
        caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
  }

}

async function sendBrandedEmail(
  eventName: string,
  to: string,
  subject: string,
  message: (settings: Awaited<ReturnType<typeof getSiteSettings>>) => EmailTemplateContent,
): Promise<EmailDeliveryResult> {
  try {
    const settings = await getSiteSettingsOrDefault();
    return await sendEmail(eventName, to, subject, message(settings), settings);
  } catch (caughtError: unknown) {
    logNotification("warn", {
      notification: eventName,
      channel: "email",
      result: "failed",
      error: caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
    return "FAILED";
  }
}

export async function notifyOrderCreated(
  order: OrderCreatedNotification,
): Promise<void> {
  try {
    await notifyCustomer(
      "order_created",
      order,
      `Order received: ${order.orderNumber}`,
      (settings) => {
        const paymentInstructions =
          order.paymentMethod === "MPESA"
            ? [
                "Complete the M-Pesa prompt sent to your phone.",
                settings.mpesaPaybillOrTill
                  ? `Paybill / Till: ${settings.mpesaPaybillOrTill}.`
                  : "",
                settings.mpesaPaymentInstructions,
              ]
                .filter(Boolean)
                .join(" ")
            : settings.cashPaymentInstructions;
        return {
          greeting: `Hello ${order.name},`,
          summary: `We have received your order ${order.orderNumber}.`,
          details: [
            { label: "Order reference", value: order.orderNumber },
            {
              label: "Payment method",
              value: order.paymentMethod === "MPESA" ? "M-Pesa" : "Cash",
            },
            { label: "Total", value: formatKes(order.totalKes) },
          ],
          paragraphs: [
            "Order items:",
            ...order.items.map(
              (item) =>
                `${item.quantity} × ${item.name}: ${formatKes(item.lineTotalKes)} (${formatKes(item.unitPriceKes)} each)`,
            ),
            ...(paymentInstructions ? [paymentInstructions] : []),
          ],
          cta: { label: "Track your order", url: trackLink() },
        };
      },
    );
  } catch (caughtError: unknown) {
    logNotification("warn", {
      notification: "order_created",
      channel: "dispatch",
      result: "failed",
      error: caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
  }
}

export async function notifyPaymentConfirmed(
  payment: PaymentConfirmedNotification,
): Promise<void> {
  try {
    await notifyCustomer(
      "payment_confirmed",
      payment,
      `Payment confirmed: ${payment.orderNumber}`,
      () => ({
        greeting: `Hello ${payment.name},`,
        summary: `Payment for order ${payment.orderNumber} has been confirmed.`,
        details: [
          { label: "Order reference", value: payment.orderNumber },
          {
            label: "Amount paid",
            value: formatKes(payment.amountKes),
          },
          {
            label: "Payment method",
            value: payment.paymentMethod === "MPESA" ? "M-Pesa" : "Cash",
          },
          { label: "Receipt/reference", value: payment.paymentReference },
        ],
        cta: { label: "Track your order", url: trackLink() },
      }),
    );
  } catch (caughtError: unknown) {
    logNotification("warn", {
      notification: "payment_confirmed",
      channel: "dispatch",
      result: "failed",
      error: caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
  }
}

export async function notifyOrderStatusUpdated(
  notification: OrderStatusNotification,
): Promise<void> {
  const statusLabel =
    notification.status === "DISPATCHED" ? "dispatched" : "delivered";
  await sendBrandedEmail(
    `order_${notification.status.toLowerCase()}`,
    notification.email,
    `Order ${statusLabel}: ${notification.orderNumber}`,
    () => ({
      greeting: `Hello ${notification.name},`,
      summary: `Your order ${notification.orderNumber} has been ${statusLabel}.`,
      details: [
        { label: "Order reference", value: notification.orderNumber },
        { label: "Status", value: statusLabel },
      ],
      cta: notification.receiptUrl
        ? { label: "View payment receipt", url: notification.receiptUrl }
        : { label: "Track your order", url: trackLink() },
    }),
  );
}

export async function notifyRefundRequested(
  notification: RefundNotification & {
    approvers: Array<{ name: string; email: string }>;
  },
): Promise<void> {
  if (notification.approvers.length === 0) {
    logNotification("warn", {
      notification: "refund_requested",
      channel: "email",
      result: "skipped",
      reason: "no_active_super_admin_recipients",
    });
    return;
  }
  await Promise.all(
    notification.approvers.map((approver) =>
      sendBrandedEmail(
        "refund_requested",
        approver.email,
        `Refund approval required: ${notification.orderNumber}`,
        () => ({
          greeting: `Hello ${approver.name},`,
          summary: `A refund request for order ${notification.orderNumber} requires independent Super Admin review.`,
          details: [
            { label: "Order reference", value: notification.orderNumber },
            { label: "Requested by", value: notification.requestedByName },
            { label: "Amount", value: formatKes(notification.amountKes) },
            { label: "Payment method", value: notification.method },
            { label: "Finance reference", value: notification.reference },
            { label: "Reason code", value: notification.reasonCode },
          ],
          paragraphs: [
            `Reason: ${notification.reason}`,
            "Review the request in the admin Orders workspace. No payout should be made before approval.",
          ],
          cta: { label: "Review refund request", url: adminOrdersLink() },
        }),
      ),
    ),
  );
}

export async function notifyRefundDecision(
  notification: RefundDecisionNotification,
): Promise<void> {
  const resultLabel =
    notification.status === "APPROVED" ? "approved" : "rejected";
  await Promise.all(
    notification.recipients.map((recipient) =>
      sendBrandedEmail(
        `refund_${notification.status.toLowerCase()}`,
        recipient.email,
        `Refund ${resultLabel}: ${notification.orderNumber}`,
        () => ({
          greeting: `Hello ${recipient.name || "Customer"},`,
          summary: `The refund request for order ${notification.orderNumber} has been ${resultLabel}.`,
          details: [
            { label: "Order reference", value: notification.orderNumber },
            { label: "Refund status", value: resultLabel },
            { label: "Amount", value: formatKes(notification.amountKes) },
            { label: "Payment method", value: notification.method },
            { label: "Finance reference", value: notification.reference },
          ],
          paragraphs:
            notification.status === "APPROVED"
              ? [
                  "The refund has been approved for external payout processing. Allow time for the payment provider or finance team to complete it.",
                ]
              : [
                  `Decision reason: ${notification.rejectionReason ?? "Please contact support for details."}`,
                ],
          cta: notification.receiptUrl
            ? {
                label: "View updated payment receipt",
                url: notification.receiptUrl,
              }
            : undefined,
        }),
      ),
    ),
  );
}

export async function notifyQuoteAccepted(
  notification: AcceptedQuoteNotification,
): Promise<void> {
  await sendBrandedEmail(
    "quote_accepted",
    notification.email,
    `Quote accepted: ${notification.quoteNumber}`,
    () => ({
      greeting: `Hello ${notification.name},`,
      summary: `Your quote ${notification.quoteNumber} has been recorded as accepted.`,
      details: [
        { label: "Quote reference", value: notification.quoteNumber },
        { label: "Quote total", value: formatKes(notification.totalKes) },
      ],
      paragraphs: ["Our team will follow up on the next steps."],
      cta: { label: "View accepted quote", url: notification.documentUrl },
    }),
  );
}

export async function notifyInstallationHandedOver(
  notification: InstallationHandoverNotification,
): Promise<void> {
  await sendBrandedEmail(
    "installation_handed_over",
    notification.email,
    `Installation handover: ${notification.orderNumber}`,
    () => ({
      greeting: `Hello ${notification.name},`,
      summary: `The installation for order ${notification.orderNumber} has been handed over.`,
      details: [
        { label: "Order reference", value: notification.orderNumber },
        { label: "Commissioning status", value: notification.commissioningStatus },
        { label: "Handover date", value: notification.handedOverAt ?? "Not recorded" },
        {
          label: "Warranty period",
          value: `${notification.warrantyStartAt ?? "Not recorded"} to ${notification.warrantyEndAt ?? "Not recorded"}`,
        },
      ],
      paragraphs: [
        ...(notification.warrantyNotes
          ? [`Warranty notes: ${notification.warrantyNotes}`]
          : []),
        ...(notification.handoverNotes
          ? [`Handover notes: ${notification.handoverNotes}`]
          : []),
        ...(notification.equipmentSerials.length > 0
          ? [
              "Recorded equipment serial numbers:",
              ...notification.equipmentSerials.map(
                (equipment) =>
                  `${equipment.equipmentType}: ${equipment.serialNumber}`,
              ),
            ]
          : []),
      ],
      cta: notification.receiptUrl
        ? {
            label: "View payment receipt",
            url: notification.receiptUrl,
          }
        : { label: "Track your order", url: trackLink() },
    }),
  );
}

export async function notifySurveyBooked(
  survey: SurveyNotification,
): Promise<void> {
  try {
    await notifySurveyUpdate("survey_booked", survey);
  } catch (caughtError: unknown) {
    logNotification("warn", {
      notification: "survey_booked",
      channel: "dispatch",
      result: "failed",
      error: caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
  }
}

export async function notifySurveyAssigned(
  survey: SurveyNotification,
): Promise<void> {
  try {
    await notifySurveyUpdate("survey_technician_assigned", survey);
  } catch (caughtError: unknown) {
    logNotification("warn", {
      notification: "survey_technician_assigned",
      channel: "dispatch",
      result: "failed",
      error: caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
  }
}

export async function sendCustomerPasswordResetEmail(
  notification: CustomerPasswordResetNotification,
): Promise<EmailDeliveryResult> {
  const settings = await getSiteSettingsOrDefault();
  return sendEmail(
    "customer_password_reset",
    notification.email,
    `Reset your ${settings.companyName} password`,
    {
      greeting: `Hello ${notification.name},`,
      summary: `We received a request to reset the password for your ${settings.companyName} customer account.`,
      details: [{ label: "Link expiry", value: "30 minutes" }],
      paragraphs: [
        "If you did not request this change, you can ignore this message.",
      ],
      cta: { label: "Reset password", url: notification.resetUrl },
    },
    settings,
  );
}

export async function sendCustomerQuoteEmail(
  notification: CustomerQuoteNotification,
): Promise<EmailDeliveryResult> {
  const parsedDate = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .safeParse(notification.validUntil);
  if (!parsedDate.success) {
    throw new Error("Quote notification expiry date must use YYYY-MM-DD.");
  }
  const validUntil = new Date(`${parsedDate.data}T00:00:00.000Z`);
  if (
    !Number.isFinite(validUntil.getTime()) ||
    validUntil.toISOString().slice(0, 10) !== parsedDate.data
  ) {
    throw new Error("Quote notification expiry date is invalid.");
  }

  const settings = await getSiteSettingsOrDefault();
  return sendEmail(
    "customer_quote",
    notification.email,
    `Your quote ${notification.quoteNumber}`,
    {
      greeting: `Hello ${notification.name},`,
      summary: `Your ${settings.companyName} quote ${notification.quoteNumber} is ready.`,
      details: [
        { label: "Quote reference", value: notification.quoteNumber },
        { label: "Total", value: formatKes(notification.totalKes) },
        {
          label: "Valid until",
          value: new Intl.DateTimeFormat("en-KE", {
            dateStyle: "long",
            timeZone: "Africa/Nairobi",
          }).format(validUntil),
        },
      ],
      paragraphs: ["The private document link expires after seven days."],
      cta: { label: "View, print, or save quote", url: notification.documentUrl },
    },
    settings,
  );
}

async function notifySurveyUpdate(
  eventName: string,
  survey: SurveyNotification,
): Promise<void> {
  const subject =
    eventName === "survey_booked"
      ? `Survey request received: ${survey.surveyNumber}`
      : `Survey scheduled: ${survey.surveyNumber}`;
  await notifyCustomer(eventName, survey, subject, (settings) => {
    const supportLink = whatsappLink(settings.whatsappNumber);
    return {
      greeting: `Hello ${survey.name},`,
      summary:
        eventName === "survey_booked"
          ? `We have received site survey request ${survey.surveyNumber}.`
          : `A technician has been assigned to survey ${survey.surveyNumber}.`,
      details: [
        { label: "Survey reference", value: survey.surveyNumber },
        { label: "Preferred date", value: formatSurveyDate(survey.preferredDate) },
        {
          label: "Service zone",
          value: `${survey.townOrEstate}, ${survey.county}`,
        },
        { label: "Available time window", value: settings.operatingHours },
      ],
      paragraphs: supportLink ? [`WhatsApp support: ${supportLink}`] : [],
      cta: { label: "Track your survey", url: trackLink() },
    };
  });
}
