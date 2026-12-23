export type PaymentMethod = "MPESA" | "CASH";

export type PaymentDisplaySettings = {
  mpesaPaybillOrTill: string;
  mpesaPaymentInstructions: string;
  cashPaymentInstructions: string;
};

export type ConfiguredPaymentDetails = {
  method: PaymentMethod;
  destination: string | null;
  instructions: string | null;
};

export function getConfiguredPaymentDetails(
  settings: PaymentDisplaySettings,
  method: PaymentMethod,
): ConfiguredPaymentDetails | null {
  const destination =
    method === "MPESA" ? settings.mpesaPaybillOrTill.trim() : "";
  const instructions =
    method === "MPESA"
      ? settings.mpesaPaymentInstructions.trim()
      : settings.cashPaymentInstructions.trim();

  if (!destination && !instructions) {
    return null;
  }

  return {
    method,
    destination: destination || null,
    instructions: instructions || null,
  };
}
