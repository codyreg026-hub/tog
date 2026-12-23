import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Clock3,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { epraLicenseDetails } from "@/lib/commercial-identity";
import { SocialIcon } from "@/components/layout/SocialIcon";
import type { SiteSettingsData } from "@/lib/site-settings";

const solutionLinks = [
  { label: "Solar calculator", href: "/calculator" },
  { label: "Shop equipment", href: "/shop" },
  { label: "Pre-built solar kits", href: "/kits" },
  { label: "Installation services", href: "/services" },
  { label: "Project portfolio", href: "/projects" },
];

const resourceLinks = [
  { label: "Financing options", href: "/financing#payment-options" },
  { label: "Warranty information", href: "/financing#warranties" },
  { label: "Knowledge hub", href: "/blog" },
  { label: "Order & survey portal", href: "/login" },
  { label: "Track Order / Survey", href: "/track" },
  { label: "Book a site survey", href: "/book-survey" },
];

function phoneHref(phone: string): string | null {
  const cleaned = phone.replace(/[^\d+]/g, "");
  return /\d{7,}/.test(cleaned) ? `tel:${cleaned}` : null;
}

function whatsappHref(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.startsWith("0")
    ? `254${digits.slice(1)}`
    : digits;
  return /^\d{10,15}$/.test(normalized)
    ? `https://wa.me/${normalized}`
    : null;
}

function FooterLinkList({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div>
      <h2 className="text-sm font-bold text-white">{title}</h2>
      <ul className="mt-4 grid gap-3 text-sm text-slate-400">
        {links.map((item) => (
          <li key={item.href}>
            <Link
              className="transition-colors hover:text-brand"
              href={item.href}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer({ settings }: { settings: SiteSettingsData }) {
  const salesPhone = phoneHref(settings.salesPhone);
  const supportPhone = phoneHref(settings.supportPhone);
  const whatsapp = whatsappHref(settings.whatsappNumber);
  const epraDetails = epraLicenseDetails(settings.epraLicenseNumber);

  return (
    <footer className="border-t border-slate-800 bg-slate-950 text-slate-300">
      <section className="bg-brand">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-9 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-ink">
              Solar for your home or business
            </p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Need help choosing a system?
            </h2>
            <p className="mt-2 text-sm leading-6 text-brand-ink">
              Use the calculator for a first estimate. We confirm system size
              and pricing after a site visit.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
            <Link
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-brand-ink transition hover:bg-brand-soft"
              href="/calculator"
            >
              Use the calculator <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <Link
              className="inline-flex items-center justify-center gap-2 rounded-full border border-brand-ink/30 px-5 py-3 text-sm font-bold text-brand-ink transition hover:bg-black/5"
              href="/book-survey"
            >
              Book a site survey
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.2fr_0.8fr_0.9fr_1.2fr] lg:gap-8 lg:px-8 lg:py-14">
        <div>
          <Link
            className="inline-flex items-center gap-2.5 font-bold text-white"
            href="/"
          >
            <BrandLogo
              companyName={settings.companyName}
              logoSubtext={settings.logoSubtext}
              logoUrl={settings.logoUrl}
              tone="dark"
            />
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-6 text-slate-400">
            {settings.tagline} Solar equipment, system planning, and installation
            services for homes, farms, and businesses.
          </p>
          <div className="mt-5 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            {epraDetails ? (
              <div className="flex items-start gap-3">
                <BadgeCheck
                  aria-hidden="true"
                  className="mt-0.5 size-5 shrink-0 text-brand"
                />
                <div>
                  <p className="text-sm font-semibold text-white">
                    EPRA licence
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    {epraDetails}
                  </p>
                </div>
              </div>
            ) : null}
            <p className={`${epraDetails ? "mt-3 border-t border-slate-800 pt-3" : ""} text-xs leading-5 text-slate-400`}>
              {settings.warrantyHighlightText}
            </p>
          </div>
        </div>

        <FooterLinkList links={solutionLinks} title="Equipment & services" />
        <FooterLinkList links={resourceLinks} title="Customer resources" />

        <div>
          <h2 className="text-sm font-bold text-white">Contact</h2>
          <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <ul className="grid gap-4 text-sm">
              {settings.salesPhone || settings.supportPhone ? (
                <li className="flex items-start gap-3">
                <Phone
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-amber-400"
                />
                <div className="grid gap-1">
                  {salesPhone ? (
                    <a className="hover:text-white" href={salesPhone}>
                      Sales: {settings.salesPhone}
                    </a>
                  ) : null}
                  {supportPhone ? (
                    <a className="hover:text-white" href={supportPhone}>
                      Support: {settings.supportPhone}
                    </a>
                  ) : null}
                </div>
                </li>
              ) : null}
              {whatsapp ? (
                <li>
                  <a
                    className="flex items-center gap-3 hover:text-white"
                    href={whatsapp}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <MessageCircle
                      aria-hidden="true"
                      className="size-4 shrink-0 text-emerald-400"
                    />
                    WhatsApp support
                  </a>
                </li>
              ) : null}
              {settings.supportEmail ? (
                <li className="flex items-start gap-3">
                <Mail
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-amber-400"
                />
                  <a
                    className="break-all hover:text-white"
                    href={`mailto:${settings.supportEmail}`}
                  >
                    {settings.supportEmail}
                  </a>
                </li>
              ) : null}
              {settings.headOfficeAddress ? (
                <li className="flex items-start gap-3">
                  <MapPin
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-amber-400"
                  />
                  <span>{settings.headOfficeAddress}</span>
                </li>
              ) : null}
              <li className="flex items-start gap-3">
                <Clock3
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-amber-400"
                />
                <span>{settings.operatingHours}</span>
              </li>
            </ul>
            {settings.mpesaPaybillOrTill ? (
              <p className="mt-4 rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs leading-5 text-slate-400">
                <span className="font-semibold text-slate-200">M-Pesa:</span>{" "}
                {settings.mpesaPaybillOrTill}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 text-xs leading-5 text-slate-400 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="font-semibold text-slate-300">Service coverage</p>
              <p className="mt-1">{settings.serviceCounties.join(" · ")}</p>
            </div>
            {settings.socialLinks.length > 0 ? (
              <nav aria-label="Social links" className="flex flex-wrap gap-2">
                {settings.socialLinks.map((social) => (
                  <a
                    aria-label={social.label}
                    className="inline-flex size-9 items-center justify-center rounded-full border border-slate-700 text-slate-300 transition-colors hover:border-brand hover:bg-brand/10 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                    href={social.href}
                    key={social.href}
                    rel="noreferrer"
                    target="_blank"
                    title={social.label}
                  >
                    <SocialIcon href={social.href} label={social.label} />
                  </a>
                ))}
              </nav>
            ) : null}
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-800 pt-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>
              © {new Date().getFullYear()} {settings.companyName}. All rights
              reserved.
            </span>
            <div className="flex flex-col gap-2 sm:items-end">
              <span>Solar equipment and installation in Kenya.</span>
              <nav aria-label="Legal and privacy" className="flex flex-wrap gap-x-4 gap-y-1">
                <Link className="hover:text-slate-300" href="/privacy">Privacy</Link>
                <Link className="hover:text-slate-300" href="/terms">Terms</Link>
                <Link className="hover:text-slate-300" href="/cookies">Cookies</Link>
              </nav>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
