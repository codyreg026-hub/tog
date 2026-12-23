import { z } from "zod";

export const PRIVACY_NOTICE_VERSION = "2026-12-15";
export const ANONYMIZED_CUSTOMER_NAME = "Anonymized Customer";

export const privacyAcknowledgementSchema = z
  .boolean()
  .refine((accepted) => accepted, "Accept the privacy notice to continue.");

export function createPrivacyConsentFields(acceptedAt = new Date()) {
  return {
    privacyConsentAt: acceptedAt,
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
  };
}

export function createSurveyConsentFields(
  acceptedAt: Date,
  includesCoordinates: boolean,
) {
  return {
    ...createPrivacyConsentFields(acceptedAt),
    locationConsentAt: includesCoordinates ? acceptedAt : null,
  };
}

export function createAnonymizedEmail(nonce: string): string {
  const safeNonce = nonce.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 64);
  if (!safeNonce) {
    throw new Error("An anonymization nonce is required.");
  }
  return `privacy-${safeNonce}@anonymized.invalid`;
}
