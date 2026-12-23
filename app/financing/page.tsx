import Link from "next/link";
import { ArrowRight, Banknote, Milestone, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const paymentOptions = [
  {
    icon: Smartphone,
    title: "M-Pesa Daraja",
    description:
      "Pay securely through the M-Pesa Daraja flow. Payment status is confirmed against the provider response before an order is marked paid.",
    note: "Instant and agreed milestone payments can be arranged where stated in the approved quote.",
  },
  {
    icon: Banknote,
    title: "Cash on delivery or in-office",
    description:
      "Cash can be paid on delivery or at the office when those terms are part of the order.",
    note: "Cash orders remain pending until authorized staff verify the receipt or reference.",
  },
  {
    icon: Milestone,
    title: "Phased installation milestones",
    description:
      "Larger projects can be divided into documented project stages so the payment schedule and work scope are clear before installation starts.",
    note: "Milestone amounts and due dates are confirmed in the written quote or agreement.",
  },
];

const warranties = [
  {
    product: "Solar panel performance",
    coverage: "25-year linear performance warranty",
    details:
      "The manufacturer’s performance schedule applies; panel product-defect coverage is separate.",
  },
  {
    product: "Hybrid inverter",
    coverage: "5-year warranty",
    details:
      "Confirm the model-specific warranty, installation requirements, and service process.",
  },
  {
    product: "LiFePO₄ battery",
    coverage: "5–10 years or cycle limit",
    details:
      "Coverage depends on brand, model, cycle count, operating conditions, and remaining capacity terms.",
  },
  {
    product: "Installation workmanship",
    coverage: "Workmanship guarantee",
    details:
      "The scope and duration are stated in the signed installation quote or handover documents.",
  },
];

export default function FinancingPage() {
  return (
    <main>
      <section className="bg-slate-950 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">
            Payments & cover
          </p>
          <h1 className="mt-3 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            Clear payment stages and written warranty terms.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-300">
            Review the available payment methods and compare indicative warranty
            coverage before approving a solar project.
          </p>
          <Button asChild className="mt-8 bg-amber-500 text-slate-950 hover:bg-amber-400">
            <Link href="/book-survey">
              Discuss your project <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      <section
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
        id="payment-options"
      >
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">
            Payment options
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Choose the approved payment plan
          </h2>
        </div>
        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {paymentOptions.map((option) => (
            <Card className="border-slate-200 bg-white shadow-sm" key={option.title}>
              <CardHeader>
                <span className="flex size-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <option.icon aria-hidden="true" className="size-5" />
                </span>
                <CardTitle className="mt-2 text-xl text-slate-900">
                  {option.title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-6 text-slate-600">{option.description}</p>
                <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-xs leading-5 text-emerald-950">
                  {option.note}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white" id="warranties">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">
              Warranty comparison
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Understand what each warranty covers
            </h2>
            <p className="mt-3 leading-7 text-slate-600">
              These are common coverage terms to compare, not a substitute for
              the product-specific warranty supplied with your system.
            </p>
          </div>
          <div className="mt-7 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[42rem] border-collapse text-left text-sm">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-5 py-4 font-semibold">Coverage</th>
                  <th className="px-5 py-4 font-semibold">Typical term</th>
                  <th className="px-5 py-4 font-semibold">What to confirm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {warranties.map((warranty) => (
                  <tr key={warranty.product}>
                    <th className="px-5 py-4 font-semibold text-slate-900">
                      {warranty.product}
                    </th>
                    <td className="px-5 py-4 font-medium text-emerald-800">
                      {warranty.coverage}
                    </td>
                    <td className="px-5 py-4 leading-6 text-slate-600">
                      {warranty.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            Warranty availability, exclusions, registration requirements, and
            claim handling vary by manufacturer and product. Request the exact
            warranty documents and workmanship terms with your quote.
          </p>
        </div>
      </section>
    </main>
  );
}
