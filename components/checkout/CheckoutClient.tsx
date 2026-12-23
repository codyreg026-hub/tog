"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  ShieldCheck,
  ShoppingBag,
  XCircle,
} from "lucide-react";
import { z } from "zod";
import { useCart } from "@/components/cart/CartProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { KENYA_COUNTIES } from "@/lib/kenya-counties";
import {
  calculateTaxBreakdown,
  formatVatRateBps,
  type TaxCategory,
  type VatPricingMode,
} from "@/lib/tax";

type CustomerDetails = {
  name: string;
  email: string;
  phone: string;
};

type CheckoutOrder = {
  orderId: string;
  orderNumber: string;
  status: "PENDING_PAYMENT" | "PENDING_CASH" | "PAID" | "CANCELLED";
  paymentMethod: "MPESA" | "CASH";
  subtotalKes: number;
  taxAmountKes: number;
  vatEnabled: boolean;
  vatPricingMode: "UNCONFIGURED" | "TAX_EXCLUSIVE" | "TAX_INCLUSIVE";
  standardVatRateBps: number;
  totalKes: number;
  checkoutToken: string;
  customerMessage?: string;
  simulated: boolean;
  mpesaCheckoutRequestId?: string;
  merchantRequestId?: string;
  receiptReference: string | null;
};

const checkoutResponseSchema = z.object({
  orderId: z.string().min(1),
  orderNumber: z.string().min(1),
  status: z.enum(["PENDING_PAYMENT", "PENDING_CASH"]),
  subtotalKes: z.number().finite().nonnegative(),
  taxAmountKes: z.number().finite().nonnegative(),
  vatEnabled: z.boolean(),
  vatPricingMode: z.enum([
    "UNCONFIGURED",
    "TAX_EXCLUSIVE",
    "TAX_INCLUSIVE",
  ]),
  standardVatRateBps: z.number().int().min(0).max(10_000),
  totalKes: z.number().finite().nonnegative(),
  checkoutToken: z.string().regex(/^[a-f0-9]{64}$/i),
  customerMessage: z.string().optional(),
  simulated: z.boolean().optional(),
  mpesaCheckoutRequestId: z.string().optional(),
  merchantRequestId: z.string().optional(),
});

const errorResponseSchema = z.object({ error: z.string() });
const statusResponseSchema = z.object({
  status: z.enum(["PENDING_PAYMENT", "PENDING_CASH", "PAID", "CANCELLED"]),
  receiptReference: z.string().nullable(),
});
const callbackResponseSchema = z.object({
  ResultCode: z.number(),
  ResultDesc: z.string(),
});

const currency = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  maximumFractionDigits: 2,
});

export function CheckoutClient({
  initialCustomer,
  taxCategoriesByCartKey,
  vatEnabled,
  vatPricingMode,
  standardVatRateBps,
}: {
  initialCustomer: CustomerDetails | null;
  taxCategoriesByCartKey: Record<string, TaxCategory>;
  vatEnabled: boolean;
  vatPricingMode: VatPricingMode;
  standardVatRateBps: number;
}) {
  const {
    items,
    subtotalKes,
    clearCart,
    isHydrated,
  } = useCart();
  const estimatedTax = calculateTaxBreakdown(
    items.map((item) => ({
      amountCents: Math.round(item.unitPriceKes * 100) * item.quantity,
      taxCategory:
        taxCategoriesByCartKey[`${item.itemType}:${item.id}`] ??
        "STANDARD_16",
    })),
    vatEnabled,
    vatPricingMode,
    standardVatRateBps,
  );
  const [customerName, setCustomerName] = useState(initialCustomer?.name ?? "");
  const [customerEmail, setCustomerEmail] = useState(initialCustomer?.email ?? "");
  const [customerPhone, setCustomerPhone] = useState(initialCustomer?.phone ?? "");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryCounty, setDeliveryCounty] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"MPESA" | "CASH">("MPESA");
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [order, setOrder] = useState<CheckoutOrder | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [pollingMessage, setPollingMessage] = useState("");

  useEffect(() => {
    if (
      !order ||
      order.paymentMethod !== "MPESA" ||
      order.status !== "PENDING_PAYMENT"
    ) {
      return;
    }

    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const response = await fetch(
          `/api/orders/${encodeURIComponent(order.orderId)}/status`,
          {
            headers: { Authorization: `Bearer ${order.checkoutToken}` },
            cache: "no-store",
          },
        );
        const payload: unknown = await response.json();
        const parsed = statusResponseSchema.safeParse(payload);
        if (!response.ok || !parsed.success) {
          setPollingMessage("Payment status is temporarily unavailable; checking again.");
        } else if (active) {
          setPollingMessage("");
          setOrder((current) =>
            current
              ? {
                  ...current,
                  status: parsed.data.status,
                  receiptReference: parsed.data.receiptReference,
                }
              : current,
          );
          if (parsed.data.status === "PAID") {
            clearCart();
            return;
          }
          if (parsed.data.status === "CANCELLED") {
            return;
          }
        }
      } catch {
        if (active) {
          console.error("Unable to poll the order payment status.");
          setPollingMessage("Payment status is temporarily unavailable; checking again.");
        }
      }

      if (active) {
        timeout = setTimeout(() => void poll(), 2500);
      }
    };

    void poll();
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [clearCart, order?.checkoutToken, order?.orderId, order?.paymentMethod, order?.status]);

  async function submitCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    if (items.length === 0) {
      setErrorMessage("Your cart is empty. Add a product or kit before checkout.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(
        paymentMethod === "MPESA"
          ? "/api/mpesa/stkpush"
          : "/api/orders/checkout",
        {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          deliveryAddress,
          deliveryCounty,
          paymentMethod,
          privacyConsent,
          items: items.map(({ itemType, id, quantity }) => ({
            itemType,
            id,
            quantity,
          })),
        }),
        },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        const errorResult = errorResponseSchema.safeParse(payload);
        setErrorMessage(
          errorResult.success
            ? errorResult.data.error
            : "Checkout could not be completed. Please review your details and try again.",
        );
        return;
      }

      const parsed = checkoutResponseSchema.safeParse(payload);
      if (!parsed.success) {
        setErrorMessage("The checkout response was invalid. Please contact sales before retrying.");
        return;
      }
      const result = parsed.data;
      const nextOrder: CheckoutOrder = {
        ...result,
        paymentMethod,
        simulated: result.simulated ?? false,
        receiptReference: null,
      };
      setOrder(nextOrder);
      if (nextOrder.status === "PENDING_CASH") {
        clearCart();
      }
    } catch {
      console.error("Unable to submit checkout.");
      setErrorMessage("Unable to reach checkout right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function simulateSandboxPayment() {
    if (
      !order?.simulated ||
      !order.mpesaCheckoutRequestId ||
      process.env.NODE_ENV === "production"
    ) {
      return;
    }
    setIsSimulating(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/payments/mpesa/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          Body: {
            stkCallback: {
              MerchantRequestID: order.merchantRequestId ?? "LOCAL_SANDBOX",
              CheckoutRequestID: order.mpesaCheckoutRequestId,
              ResultCode: 0,
              ResultDesc: "Local sandbox payment simulation.",
              CallbackMetadata: {
                Item: [
                  { Name: "Amount", Value: order.totalKes },
                  {
                    Name: "MpesaReceiptNumber",
                    Value: `DEV${Date.now()}${Math.floor(Math.random() * 1000000)}`,
                  },
                ],
              },
            },
          },
        }),
      });
      const payload: unknown = await response.json();
      const parsed = callbackResponseSchema.safeParse(payload);
      if (!response.ok || !parsed.success || parsed.data.ResultCode !== 0) {
        const errorResult = errorResponseSchema.safeParse(payload);
        setErrorMessage(
          errorResult.success
            ? errorResult.data.error
            : "The local payment simulation could not be processed.",
        );
      }
    } catch {
      console.error("Unable to submit the local M-Pesa simulation.");
      setErrorMessage("The local payment simulation could not be processed.");
    } finally {
      setIsSimulating(false);
    }
  }

  if (!isHydrated) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center text-slate-600">
        Preparing your cart…
      </div>
    );
  }

  if (order?.status === "PENDING_CASH") {
    return (
      <Card className="mx-auto max-w-2xl border-emerald-200 bg-white">
        <CardHeader>
          <Badge className="w-fit bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
            Order placed
          </Badge>
          <CardTitle className="text-2xl text-slate-900">
            Thank you, your order is reserved
          </CardTitle>
          <CardDescription>
            Pay by cash on delivery or at our office. Our team will contact you to
            coordinate the next steps.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <OrderReference order={order} />
          <Button asChild variant="outline">
            <Link href="/shop">Continue shopping</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (order?.status === "PAID") {
    return (
      <Card className="mx-auto max-w-2xl border-emerald-200 bg-white">
        <CardHeader>
          <CheckCircle2 className="size-10 text-emerald-600" aria-hidden="true" />
          <CardTitle className="text-2xl text-slate-900">Payment received</CardTitle>
          <CardDescription>
            Your M-Pesa payment is confirmed. We will contact you to coordinate
            delivery and installation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <OrderReference order={order} />
          <Button asChild>
            <Link href="/dashboard/customer">View your solar portal</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (order?.status === "CANCELLED") {
    return (
      <Card className="mx-auto max-w-2xl border-rose-200 bg-white">
        <CardHeader>
          <XCircle className="size-10 text-rose-600" aria-hidden="true" />
          <CardTitle className="text-2xl text-slate-900">Payment was not completed</CardTitle>
          <CardDescription>
            Your order was not charged. You can try checkout again or choose cash.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <OrderReference order={order} />
          <Button
            variant="outline"
            onClick={() => {
              setOrder(null);
              setErrorMessage("");
            }}
          >
            Return to checkout
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (order?.status === "PENDING_PAYMENT") {
    return (
      <Card className="mx-auto max-w-2xl bg-white">
        <CardHeader>
          <div className="flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <LoaderCircle className="size-6 animate-spin" aria-hidden="true" />
          </div>
          <CardTitle className="text-2xl text-slate-900">
            Waiting for M-Pesa PIN confirmation…
          </CardTitle>
          <CardDescription>
            {order.customerMessage ??
              "Check your phone and enter your M-Pesa PIN to complete payment."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <OrderReference order={order} />
          <p aria-live="polite" className="text-sm text-slate-600">
            {pollingMessage || "We are securely checking for your payment confirmation."}
          </p>
          {order.simulated &&
            order.mpesaCheckoutRequestId?.startsWith("ws_CO_SANDBOX_") &&
            process.env.NODE_ENV !== "production" && (
              <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50 p-4">
                <p className="mb-3 text-sm text-amber-950">
                  Local development only: no handset prompt was sent.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSimulating}
                  onClick={() => void simulateSandboxPayment()}
                >
                  {isSimulating ? "Simulating…" : "Simulate Daraja Callback Success"}
                </Button>
              </div>
            )}
          {errorMessage && (
            <p role="alert" className="text-sm font-medium text-rose-700">
              {errorMessage}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card className="mx-auto max-w-2xl bg-white text-center">
        <CardHeader>
          <ShoppingBag className="mx-auto size-10 text-slate-400" aria-hidden="true" />
          <CardTitle className="text-2xl text-slate-900">Your cart is empty</CardTitle>
          <CardDescription>
            Add solar equipment or a pre-built kit to continue to checkout.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/shop">Browse the shop</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <form className="space-y-6" onSubmit={submitCheckout}>
        <Card className="bg-white">
          <CardHeader>
            <CardTitle className="text-xl text-slate-900">Contact and delivery</CardTitle>
            <CardDescription>
              We use these details to confirm your order and coordinate delivery.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="customerName">
              <Input
                id="customerName"
                autoComplete="name"
                minLength={2}
                maxLength={191}
                required
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
              />
            </Field>
            <Field label="Email address" htmlFor="customerEmail">
              <Input
                id="customerEmail"
                type="email"
                autoComplete="email"
                maxLength={191}
                required
                value={customerEmail}
                onChange={(event) => setCustomerEmail(event.target.value)}
              />
            </Field>
            <Field label="M-Pesa / contact phone" htmlFor="customerPhone">
              <Input
                id="customerPhone"
                type="tel"
                autoComplete="tel"
                placeholder="0712 345 678"
                required
                value={customerPhone}
                onChange={(event) => setCustomerPhone(event.target.value)}
              />
            </Field>
            <Field label="County" htmlFor="deliveryCounty">
              <select
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                id="deliveryCounty"
                autoComplete="address-level1"
                required
                value={deliveryCounty}
                onChange={(event) =>
                  setDeliveryCounty(event.currentTarget.value)
                }
              >
                <option value="">Select a county</option>
                {KENYA_COUNTIES.map((county) => (
                  <option key={county} value={county}>
                    {county}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Delivery address / location" htmlFor="deliveryAddress" wide>
              <textarea
                id="deliveryAddress"
                autoComplete="street-address"
                maxLength={2000}
                required
                rows={3}
                value={deliveryAddress}
                onChange={(event) => setDeliveryAddress(event.target.value)}
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                placeholder="Building, estate, town, and any directions"
              />
            </Field>
          </CardContent>
        </Card>

        <Card className="bg-white">
          <CardHeader>
            <CardTitle className="text-xl text-slate-900">Choose how to pay</CardTitle>
            <CardDescription>
              M-Pesa Express or cash on delivery / in-office cash.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <PaymentChoice
              title="M-Pesa Express"
              description="Receive a secure STK Push on your phone."
              selected={paymentMethod === "MPESA"}
              onClick={() => setPaymentMethod("MPESA")}
            />
            <PaymentChoice
              title="Cash"
              description="Pay on delivery or at our office."
              selected={paymentMethod === "CASH"}
              onClick={() => setPaymentMethod("CASH")}
            />
          </CardContent>
        </Card>

        <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700">
          <input
            checked={privacyConsent}
            className="mt-1 size-4 accent-emerald-700"
            onChange={(event) => setPrivacyConsent(event.target.checked)}
            required
            type="checkbox"
          />
          <span>
            I have read the{" "}
            <Link
              className="font-medium text-brand-ink underline underline-offset-4"
              href="/privacy"
              target="_blank"
            >
              Privacy Notice
            </Link>
            . I acknowledge that my contact and delivery details will be used
            to process payment, fulfil this order, and provide support.
          </span>
        </label>

        {errorMessage && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {errorMessage}
          </p>
        )}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <Button asChild variant="outline">
            <Link href="/shop">
              <ArrowLeft aria-hidden="true" />
              Back to shop
            </Link>
          </Button>
          <Button type="submit" className="bg-brand text-brand-ink hover:bg-brand-hover" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <LoaderCircle className="animate-spin" aria-hidden="true" />
                Placing order…
              </>
            ) : paymentMethod === "MPESA" ? (
              "Place order and request M-Pesa"
            ) : (
              "Place cash order"
            )}
          </Button>
        </div>
      </form>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <Card className="bg-white">
          <CardHeader>
            <CardTitle className="text-xl text-slate-900">Order summary</CardTitle>
            <CardDescription>{items.length} distinct cart item(s)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={`${item.itemType}:${item.id}`}
                  className="flex items-start justify-between gap-4 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="mt-1 text-slate-500">
                      {item.itemType === "KIT" ? "Solar kit" : "Equipment"} · Qty {item.quantity}
                    </p>
                  </div>
                  <p className="shrink-0 font-medium text-slate-900">
                    {currency.format(item.unitPriceKes * item.quantity)}
                  </p>
                </div>
              ))}
            </div>
            <div className="border-t pt-4">
              <div className="space-y-2 text-sm text-slate-700">
                <p className="flex justify-between gap-3">
                  <span>Subtotal</span>
                  <span>
                    {currency.format(estimatedTax.subtotalCents / 100)}
                  </span>
                </p>
                {vatEnabled ? (
                  <>
                    {estimatedTax.categories.EXEMPT.baseCents > 0 ? (
                      <p className="flex justify-between gap-3 text-xs">
                        <span>VAT-exempt items</span>
                        <span>
                          {currency.format(
                            estimatedTax.categories.EXEMPT.baseCents / 100,
                          )}
                        </span>
                      </p>
                    ) : null}
                    {estimatedTax.categories.ZERO_RATED.baseCents > 0 ? (
                      <p className="flex justify-between gap-3 text-xs">
                        <span>Zero-rated items</span>
                        <span>
                          {currency.format(
                            estimatedTax.categories.ZERO_RATED.baseCents / 100,
                          )}
                        </span>
                      </p>
                    ) : null}
                    <p className="flex justify-between gap-3">
                      <span>
                        VAT {formatVatRateBps(standardVatRateBps)}
                        {vatPricingMode === "TAX_INCLUSIVE"
                          ? " (included)"
                          : ""}
                      </span>
                      <span>
                        {currency.format(
                          estimatedTax.taxAmountCents / 100,
                        )}
                      </span>
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-500">
                    VAT is not applied. The final amount is confirmed by the
                    server.
                  </p>
                )}
                <p className="flex justify-between gap-3 border-t border-slate-200 pt-2 text-base font-semibold text-slate-900">
                  <span>Estimated total</span>
                  <span>
                    {currency.format(estimatedTax.totalCents / 100)}
                  </span>
                </p>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Prices and tax classification are re-checked against the live
                catalog when you place the order.
              </p>
              <p className="mt-2 text-[10px] leading-4 text-slate-500">
                Official KRA eTIMS tax invoices are issued separately under the
                company tax compliance procedure.
              </p>
            </div>
            <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>Payment details are processed securely. We never store your M-Pesa PIN.</span>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  wide = false,
  children,
}: {
  label: string;
  htmlFor: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-slate-800">
        {label}
      </label>
      {children}
    </div>
  );
}

function PaymentChoice({
  title,
  description,
  selected,
  onClick,
}: {
  title: string;
  description: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`rounded-lg border p-4 text-left transition-colors ${
        selected
          ? "border-brand bg-brand-soft ring-1 ring-brand"
          : "border-slate-200 hover:border-slate-400"
      }`}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="font-semibold text-slate-900">{title}</span>
        {selected && <CheckCircle2 className="size-4 text-emerald-700" aria-hidden="true" />}
      </span>
      <span className="mt-1 block text-sm text-slate-600">{description}</span>
    </button>
  );
}

function OrderReference({ order }: { order: CheckoutOrder }) {
  return (
    <div className="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-2">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          Order reference
        </p>
        <p className="mt-1 font-semibold text-slate-900">{order.orderNumber}</p>
      </div>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {order.status === "PAID" ? "Total paid" : "Total due"}
        </p>
        <div className="mt-1 space-y-1 text-sm text-slate-700">
          <p className="flex justify-between gap-3">
            <span>Subtotal</span>
            <span>{currency.format(order.subtotalKes)}</span>
          </p>
          {order.vatEnabled ? (
            <p className="flex justify-between gap-3">
              <span>
                VAT {formatVatRateBps(order.standardVatRateBps)}
                {order.vatPricingMode === "TAX_INCLUSIVE"
                  ? " (included)"
                  : ""}
              </span>
              <span>{currency.format(order.taxAmountKes)}</span>
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              VAT was not applied to this order.
            </p>
          )}
          <p className="flex justify-between gap-3 border-t border-slate-200 pt-1 font-semibold text-slate-900">
            <span>Total</span>
            <span>{currency.format(order.totalKes)}</span>
          </p>
        </div>
        <p className="mt-2 text-[10px] leading-4 text-slate-500">
          Official KRA eTIMS tax invoices are issued separately under the
          company tax compliance procedure.
        </p>
      </div>
      {order.receiptReference && (
        <div className="sm:col-span-2">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            M-Pesa receipt
          </p>
          <p className="mt-1 font-semibold text-slate-900">{order.receiptReference}</p>
        </div>
      )}
      <div className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2">
        {order.status === "PAID" ? (
          <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
        ) : (
            <Clock3 className="size-4 text-amber-600" aria-hidden="true" />
        )}
        {order.status === "PAID" ? "Payment confirmed" : "Payment due on delivery or at the office"}
      </div>
    </div>
  );
}
