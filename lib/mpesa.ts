import "server-only";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { assertProductionConfiguration } from "@/lib/production-config";

const KENYAN_PHONE_PATTERN = /^(?:0[17]\d{8}|\+254[17]\d{8}|254[17]\d{8})$/;

export const kenyanPhoneSchema = z
  .string()
  .trim()
  .regex(
    KENYAN_PHONE_PATTERN,
    "Enter a valid Kenyan mobile number, such as 0712345678 or +254712345678.",
  )
  .transform((phone) => {
    const digits = phone.replace(/\D/g, "");
    return digits.startsWith("0") ? `254${digits.slice(1)}` : digits;
  });

const stkPushInputSchema = z.object({
  phone: kenyanPhoneSchema,
  amountKes: z.number().int().min(1).max(99_999_999),
  accountReference: z
    .string()
    .trim()
    .min(1)
    .max(12)
    .regex(/^[A-Za-z0-9.-]+$/),
  transactionDesc: z.string().trim().min(1).max(13),
});

const mpesaConfigSchema = z
  .object({
    consumerKey: z.string().trim().min(1).max(512),
    consumerSecret: z.string().trim().min(1).max(512),
    shortcode: z.string().trim().regex(/^\d{5,6}$/),
    passkey: z.string().trim().min(1).max(512),
    callbackUrl: z
      .string()
      .url()
      .refine((value) => {
        const url = new URL(value);
        return (
          url.protocol === "https:" &&
          url.username.length === 0 &&
          url.password.length === 0 &&
          url.hash.length === 0
        );
      }),
  })
  .strict();

export type StkPushResult = {
  checkoutRequestId: string;
  merchantRequestId: string;
  customerMessage: string;
  simulated: boolean;
};

function getTimestamp(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value;
  const timestamp = [
    value("year"),
    value("month"),
    value("day"),
    value("hour"),
    value("minute"),
    value("second"),
  ];

  if (timestamp.some((part) => part === undefined)) {
    throw new Error("Unable to generate the M-Pesa request timestamp.");
  }
  return timestamp.join("");
}

function getMpesaEnvironment(): "sandbox" | "production" {
  const environment = process.env.MPESA_ENVIRONMENT?.trim().toLowerCase() ?? "sandbox";
  if (environment !== "sandbox" && environment !== "production") {
    throw new Error("MPESA_ENVIRONMENT must be set to sandbox or production.");
  }
  return environment;
}

function getBaseUrl(): string {
  return getMpesaEnvironment() === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
}

function simulateStkPush(): StkPushResult {
  const suffix = randomBytes(8).toString("hex").toUpperCase();
  return {
    checkoutRequestId: `ws_CO_SANDBOX_${Date.now()}_${suffix}`,
    merchantRequestId: `SANDBOX_${suffix}`,
    customerMessage:
      "Local sandbox simulation: no M-Pesa prompt was sent to a handset.",
    simulated: true,
  };
}

export async function initiateMpesaStkPush({
  phone,
  amountKes,
  accountReference,
  transactionDesc,
}: {
  phone: string;
  amountKes: number;
  accountReference: string;
  transactionDesc: string;
}): Promise<StkPushResult> {
  assertProductionConfiguration();
  const input = stkPushInputSchema.parse({
    phone,
    amountKes,
    accountReference,
    transactionDesc,
  });
  const rawConfig = {
    consumerKey: process.env.MPESA_CONSUMER_KEY?.trim() ?? "",
    consumerSecret: process.env.MPESA_CONSUMER_SECRET?.trim() ?? "",
    shortcode: process.env.MPESA_SHORTCODE?.trim() ?? "",
    passkey: process.env.MPESA_PASSKEY?.trim() ?? "",
    callbackUrl: process.env.MPESA_CALLBACK_URL?.trim() ?? "",
  };
  const environment = getMpesaEnvironment();
  const missingConfig = Object.values(rawConfig).some(
    (value) => value.length === 0,
  );

  if (
    missingConfig &&
    process.env.NODE_ENV !== "production" &&
    environment === "sandbox"
  ) {
    return simulateStkPush();
  }
  if (missingConfig) {
    throw new Error("M-Pesa Daraja credentials and callback URL must be configured.");
  }
  const parsedConfig = mpesaConfigSchema.safeParse(rawConfig);
  if (!parsedConfig.success) {
    throw new Error("M-Pesa Daraja configuration is invalid.");
  }
  const config = parsedConfig.data;
  if (environment === "production" && process.env.NODE_ENV !== "production") {
    throw new Error("Live M-Pesa payments are disabled outside production.");
  }

  const baseUrl = getBaseUrl();
  const oauthResponse = await fetch(
    `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: {
        Authorization: `Basic ${Buffer.from(
          `${config.consumerKey}:${config.consumerSecret}`,
        ).toString("base64")}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!oauthResponse.ok) {
    throw new Error(`M-Pesa OAuth request failed with HTTP ${oauthResponse.status}.`);
  }

  const oauthPayload: unknown = await oauthResponse.json();
  const oauthResult = z
    .object({ access_token: z.string().min(1) })
    .passthrough()
    .safeParse(oauthPayload);
  if (!oauthResult.success) {
    throw new Error("M-Pesa OAuth returned an invalid response.");
  }

  const timestamp = getTimestamp();
  const password = Buffer.from(
    `${config.shortcode}${config.passkey}${timestamp}`,
  ).toString("base64");
  const stkResponse = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${oauthResult.data.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: config.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: input.amountKes,
      PartyA: input.phone,
      PartyB: config.shortcode,
      PhoneNumber: input.phone,
      CallBackURL: config.callbackUrl,
      AccountReference: input.accountReference,
      TransactionDesc: input.transactionDesc,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!stkResponse.ok) {
    throw new Error(`M-Pesa STK Push failed with HTTP ${stkResponse.status}.`);
  }

  const stkPayload: unknown = await stkResponse.json();
  const stkResult = z
    .object({
      ResponseCode: z.string(),
      CheckoutRequestID: z
        .string()
        .min(1)
        .max(191)
        .regex(/^ws_[A-Za-z0-9._-]{3,180}$/),
      MerchantRequestID: z.string().min(1),
      ResponseDescription: z.string().optional(),
      CustomerMessage: z.string().optional(),
    })
    .passthrough()
    .safeParse(stkPayload);
  if (!stkResult.success) {
    throw new Error("M-Pesa STK Push returned an invalid response.");
  }
  if (stkResult.data.ResponseCode !== "0") {
    throw new Error(
      stkResult.data.ResponseDescription ?? "M-Pesa rejected the STK Push request.",
    );
  }

  return {
    checkoutRequestId: stkResult.data.CheckoutRequestID,
    merchantRequestId: stkResult.data.MerchantRequestID,
    customerMessage:
      stkResult.data.CustomerMessage ??
      "Check your phone and enter your M-Pesa PIN to complete payment.",
    simulated: false,
  };
}
