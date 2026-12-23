export type ToastKind = "success" | "warning" | "error" | "info";
export type PromptBannerVariant = "default" | "success" | "warning" | "danger";

export type ConfirmDialogValues = {
  fields: Record<string, string>;
  confirmationText: string;
  reason: string;
};

export function isConfirmDialogReady(input: {
  values: ConfirmDialogValues;
  confirmationText?: string;
  requiredFields?: readonly string[];
  reasonRequired?: boolean;
}): boolean {
  if (
    input.confirmationText &&
    input.values.confirmationText.trim() !== input.confirmationText
  ) {
    return false;
  }
  if (
    input.requiredFields?.some(
      (field) => !input.values.fields[field]?.trim(),
    )
  ) {
    return false;
  }
  return !input.reasonRequired || Boolean(input.values.reason.trim());
}

export function getPromptBannerRole(
  variant: PromptBannerVariant,
): "status" | "alert" {
  return variant === "danger" ? "alert" : "status";
}

export function appendToast<T>(
  current: readonly T[],
  next: T,
  limit = 5,
): T[] {
  return [...current, next].slice(-Math.max(1, limit));
}

export function removeToast<T extends { id: string }>(
  current: readonly T[],
  id: string,
): T[] {
  return current.filter((item) => item.id !== id);
}
