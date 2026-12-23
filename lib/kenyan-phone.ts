import { z } from "zod";

const KENYAN_MOBILE_PATTERN = /^254[17]\d{8}$/;

export function normalizeKenyanPhone(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\+?[0-9 ()-]+$/.test(trimmed)) {
    return null;
  }

  const compact = trimmed.replace(/[ ()-]/g, "");
  if (/^0[17]\d{8}$/.test(compact)) {
    return `254${compact.slice(1)}`;
  }

  const normalized = compact.startsWith("+")
    ? compact.slice(1)
    : compact;
  return KENYAN_MOBILE_PATTERN.test(normalized) ? normalized : null;
}

export const normalizedKenyanPhoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .transform((value, context) => {
    const normalized = normalizeKenyanPhone(value);
    if (!normalized) {
      context.addIssue({
        code: "custom",
        message:
          "Enter a valid Kenyan mobile number, such as 0712345678 or +254712345678.",
      });
      return z.NEVER;
    }
    return normalized;
  });
