import { POST as createCheckoutOrder } from "@/app/api/orders/checkout/route";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return createCheckoutOrder(request);
}
