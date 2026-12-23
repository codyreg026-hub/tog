import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";

export const metadata: Metadata = {
  title: "Page not found",
};

const recoveryLinks = [
  { href: "/", label: "Home" },
  { href: "/calculator", label: "Solar Calculator" },
  { href: "/shop", label: "Shop" },
  { href: "/track", label: "Track an Order or Survey" },
  { href: "/book-survey", label: "Book a Site Survey" },
];

export default async function NotFound() {
  const settings = await getSiteSettingsOrDefault();
  const whatsappDigits = settings.whatsappNumber.replace(/\D/g, "");
  const whatsappHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}`
    : null;

  return (
    <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 px-4 py-12">
      <Card className="w-full max-w-3xl border-brand-border bg-white shadow-sm">
        <CardHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
            <SearchX aria-hidden="true" className="size-5" />
          </div>
          <p className="text-sm font-semibold text-slate-600">
            {settings.companyName}
          </p>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-ink">
            404 · Page not found
          </p>
          <CardTitle className="text-2xl text-slate-950">
            We could not find that page
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-6 text-slate-600">
            The address may have changed, or the page may no longer be
            available. Choose where you would like to go next.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {recoveryLinks.map((link) => (
              <Button
                asChild
                key={link.href}
                variant={link.href === "/" ? "default" : "outline"}
              >
                <Link href={link.href}>{link.label}</Link>
              </Button>
            ))}
          </div>
          {settings.supportPhone ||
          settings.supportEmail ||
          whatsappHref ? (
            <div className="mt-7 border-t border-slate-100 pt-4 text-sm text-slate-600">
              <p className="flex flex-wrap items-center gap-x-1">
                <span>Need a hand? Contact {settings.companyName}:</span>
                {settings.supportPhone ? <span>{settings.supportPhone}</span> : null}
                {settings.supportEmail ? (
                  <a
                    className="font-medium text-brand-ink underline underline-offset-2"
                    href={`mailto:${settings.supportEmail}`}
                  >
                    {settings.supportEmail}
                  </a>
                ) : null}
                {whatsappHref ? (
                  <a
                    className="font-medium text-brand-ink underline underline-offset-2"
                    href={whatsappHref}
                    rel="noreferrer"
                    target="_blank"
                  >
                    WhatsApp support
                  </a>
                ) : null}
              </p>
            </div>
          ) : null}
          <Link
            className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950"
            href="/"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to the storefront
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
