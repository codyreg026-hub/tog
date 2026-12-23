export function createReceiptNumber(orderNumber: string, paidAt: Date): string {
  return `RCP-${paidAt.getUTCFullYear()}-${orderNumber}`;
}
