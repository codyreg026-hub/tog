export const QUOTE_SERVICE_PRESETS = [
  {
    id: "INSTALLATION",
    label: "Solar system installation",
    description: "Solar system installation",
  },
  {
    id: "MOUNTING_STRUCTURE",
    label: "Mounting structure",
    description: "Solar panel mounting structure",
  },
  {
    id: "COMMISSIONING",
    label: "Commissioning",
    description: "System commissioning and testing",
  },
  {
    id: "CUSTOM_ENGINEERING",
    label: "Custom engineering",
    description: "Custom engineering",
  },
] as const;

export type QuoteServicePresetId =
  (typeof QUOTE_SERVICE_PRESETS)[number]["id"];

export function calculateQuoteServicePresetRateCents(
  equipmentSubtotalCents: number,
): number {
  return Math.round(equipmentSubtotalCents / 5);
}
