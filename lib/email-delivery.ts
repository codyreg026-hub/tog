import { z } from "zod";

export type EmailDeliveryResult = "SENT" | "SKIPPED" | "FAILED";

const emailInputSchema = z
  .object({
    apiKey: z.string().trim().min(1).max(2048),
    from: z.string().trim().min(1).max(320),
    to: z.string().trim().email().max(320),
    subject: z.string().min(1).max(200),
    html: z.string().min(1).max(100_000),
    text: z.string().min(1).max(20_000),
  })
  .strict();

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

export type EmailEnvironment = {
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
};

type NotificationLogger = Pick<Console, "info" | "warn">;

function logNotification(
  logger: NotificationLogger,
  level: "info" | "warn",
  details: Record<string, string | string[]>,
): void {
  const record = JSON.stringify({
    event: "transactional_notification",
    ...details,
  });
  logger[level](record);
}

export function createResendRequestBody(
  from: string,
  message: EmailMessage,
): {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  reply_to?: string;
} {
  return {
    from,
    to: [message.to],
    subject: message.subject,
    html: message.html,
    text: message.text,
    ...(message.replyTo ? { reply_to: message.replyTo } : {}),
  };
}

export async function sendResendEmail(
  eventName: string,
  message: EmailMessage,
  {
    environment = {
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      EMAIL_FROM: process.env.EMAIL_FROM,
    },
    fetcher = fetch,
    logger = console,
  }: {
    environment?: EmailEnvironment;
    fetcher?: typeof fetch;
    logger?: NotificationLogger;
  } = {},
): Promise<EmailDeliveryResult> {
  const recipientDomain = message.to.trim().toLowerCase().split("@").at(-1);
  const blockedTestRecipient =
    recipientDomain === "invalid" || recipientDomain?.endsWith(".invalid") === true;
  const rawConfig = {
    apiKey: environment.RESEND_API_KEY ?? "",
    from: environment.EMAIL_FROM ?? "",
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  };
  const parsed = emailInputSchema.safeParse(rawConfig);
  if (!parsed.success || blockedTestRecipient) {
    const missingConfig = [
      ...(rawConfig.apiKey.trim() ? [] : ["RESEND_API_KEY"]),
      ...(rawConfig.from.trim() ? [] : ["EMAIL_FROM"]),
    ];
    const recipientInvalid =
      blockedTestRecipient ||
      !z.string().trim().email().max(320).safeParse(message.to).success;
    logNotification(logger, "warn", {
      notification: eventName,
      channel: "email",
      result: "skipped",
      reason: missingConfig.length > 0
        ? "provider_not_configured"
        : "invalid_message_or_recipient",
      ...(missingConfig.length > 0 ? { missingConfig } : {}),
      ...(recipientInvalid ? { recipient: "invalid" } : {}),
    });
    return "SKIPPED";
  }
  const validReplyTo =
    message.replyTo === undefined
      ? undefined
      : z.string().trim().email().max(320).safeParse(message.replyTo);
  if (validReplyTo && !validReplyTo.success) {
    logNotification(logger, "warn", {
      notification: eventName,
      channel: "email",
      result: "reply_to_omitted",
      reason: "invalid_reply_to_address",
    });
  }

  try {
    const response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${parsed.data.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        createResendRequestBody(parsed.data.from, {
          to: parsed.data.to,
          subject: parsed.data.subject,
          html: parsed.data.html,
          text: parsed.data.text,
          ...(validReplyTo?.success
            ? { replyTo: validReplyTo.data }
            : {}),
        }),
      ),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      logNotification(logger, "warn", {
        notification: eventName,
        channel: "email",
        result: "failed",
        httpStatus: String(response.status),
      });
      return "FAILED";
    }
    logNotification(logger, "info", {
      notification: eventName,
      channel: "email",
      result: "sent",
    });
    return "SENT";
  } catch (caughtError: unknown) {
    logNotification(logger, "warn", {
      notification: eventName,
      channel: "email",
      result: "failed",
      error: caughtError instanceof Error ? caughtError.name : "UnknownError",
    });
    return "FAILED";
  }
}
