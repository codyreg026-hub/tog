import type { Metadata } from "next";
import { TrackLookupForm } from "@/components/track/TrackLookupForm";
import { getSiteSettings } from "@/lib/site-settings";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  return {
    title: "Track Order or Survey",
    description: `Securely check the status of a ${settings.companyName} order or site survey using your reference and Kenyan phone number.`,
  };
}

export default function TrackPage() {
  return (
    <main className="bg-slate-50">
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="mb-8 max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">
            Order and survey status
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Track Order or Survey
          </h1>
          <p className="mt-3 text-base leading-7 text-slate-600">
            Enter your reference and phone number to see order or survey
            progress. Internal staff notes and assignments are not shown.
          </p>
        </div>
        <TrackLookupForm />
      </section>
    </main>
  );
}
