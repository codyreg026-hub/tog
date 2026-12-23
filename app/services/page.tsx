import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Droplets,
  Home,
  SearchCheck,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const serviceAreas = [
  {
    icon: Home,
    title: "Residential Hybrid & Backup Solar",
    description:
      "Solar and battery systems planned around how a household uses power, from essential backup to broader daytime self-consumption.",
    examples: [
      "Homes and apartments",
      "Essential-load backup",
      "Estate and shared-area backup planning",
    ],
  },
  {
    icon: Building2,
    title: "Commercial & Institutional Solar",
    description:
      "Site-specific PV and hybrid designs that consider operating hours, critical circuits, roof conditions, and expansion needs.",
    examples: [
      "Offices, schools, clinics, and retail",
      "Daytime energy-cost reduction",
      "Backup for selected critical loads",
    ],
  },
  {
    icon: Droplets,
    title: "Agricultural & Solar Water Pumping",
    description:
      "Solar pumping and storage options sized to water demand, borehole data, irrigation schedules, and equipment starting requirements.",
    examples: [
      "Borehole and surface-water pumping",
      "Drip irrigation and tank filling",
      "Cold-room and farm-critical-load backup",
    ],
  },
];

const workflow = [
  {
    number: "01",
    icon: SearchCheck,
    title: "Site Survey & Load Audit",
    detail:
      "Review the site, energy use, existing electrical equipment, roof or pump conditions, and backup priorities.",
  },
  {
    number: "02",
    icon: Settings2,
    title: "System Engineering & Quote",
    detail:
      "Prepare a system design and itemized quote that explains capacity, equipment, assumptions, and options.",
  },
  {
    number: "03",
    icon: Building2,
    title: "Certified Installation",
    detail:
      "Schedule the agreed installation with appropriate electrical protection, mounting, cabling, and safety checks.",
  },
  {
    number: "04",
    icon: ShieldCheck,
    title: "Commissioning & Warranty",
    detail:
      "Test system operation, explain controls and maintenance, and hand over the applicable product and workmanship terms.",
  },
];

export default function ServicesPage() {
  return (
    <main>
      <section className="bg-slate-950 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">
            Solar services
          </p>
          <h1 className="mt-3 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            Solar systems engineered for the work they need to do.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-300">
            From home backup to water pumping, start with the site, the load, and
            a clear plan for how the system will be used.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild className="bg-amber-500 text-slate-950 hover:bg-amber-400">
              <Link href="/book-survey">
                Book a site survey <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
            <Button
              asChild
              className="border-slate-600 bg-white/5 text-white hover:bg-white/10"
              variant="outline"
            >
              <Link href="/calculator">Start with the solar calculator</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">
            What we design
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Three core service areas
          </h2>
        </div>
        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {serviceAreas.map((service) => (
            <Card className="border-slate-200 bg-white shadow-sm" key={service.title}>
              <CardHeader>
                <span className="flex size-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <service.icon aria-hidden="true" className="size-5" />
                </span>
                <CardTitle className="mt-2 text-xl leading-7 text-slate-900">
                  {service.title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-6 text-slate-600">{service.description}</p>
                <ul className="mt-5 grid gap-2">
                  {service.examples.map((example) => (
                    <li className="flex gap-2 text-sm text-slate-700" key={example}>
                      <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald-600" />
                      {example}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">
              From first visit to handover
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              A clear engineering workflow
            </h2>
          </div>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {workflow.map((step) => (
              <li
                className="rounded-2xl border border-slate-200 bg-slate-50 p-5"
                key={step.number}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-amber-700">{step.number}</span>
                  <step.icon aria-hidden="true" className="size-5 text-emerald-700" />
                </div>
                <h3 className="mt-5 font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{step.detail}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild className="bg-emerald-700 text-white hover:bg-emerald-800">
              <Link href="/book-survey">Book Site Survey</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/calculator">Size Your Solar System</Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
