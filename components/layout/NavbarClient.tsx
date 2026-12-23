"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BadgeCheck,
  Menu,
  MessageCircle,
  Phone,
  ShoppingCart,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { SignOutButton } from "@/components/layout/SignOutButton";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { epraLicenseDetails } from "@/lib/commercial-identity";
import { useCart } from "@/components/cart/CartProvider";
import { ROLE_RANKS, type UserRole } from "@/lib/roles";
import type { SiteSettingsData } from "@/lib/site-settings";

const navigationLinks = [
  { label: "Home", href: "/" },
  { label: "Calculator", href: "/calculator" },
  { label: "Shop", href: "/shop" },
  { label: "Kits", href: "/kits" },
  { label: "Services", href: "/services" },
  { label: "Projects", href: "/projects" },
  { label: "Blog", href: "/blog" },
];

const roleLabels: Record<UserRole, string> = {
  CUSTOMER: "Customer",
  TECHNICIAN: "Technician",
  SALES_AGENT: "Sales Agent",
  OPERATIONS_MANAGER: "Operations",
  SUPER_ADMIN: "Super Admin",
};

function CartTrigger({ compact = false }: { compact?: boolean }) {
  const { totalItems, setIsOpen } = useCart();

  return (
    <button
      aria-label={`Open shopping cart, ${totalItems} ${
        totalItems === 1 ? "item" : "items"
      }`}
      className={cn(
        "relative flex size-9 items-center justify-center rounded-full border border-slate-200 text-slate-700 transition hover:border-brand-border hover:bg-brand-soft hover:text-brand-ink",
        compact && "size-10",
      )}
      onClick={() => setIsOpen(true)}
      type="button"
    >
      <ShoppingCart aria-hidden="true" className="size-4.5" />
      <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-brand px-1 text-[9px] font-extrabold leading-none text-brand-ink">
        {totalItems > 99 ? "99+" : totalItems}
      </span>
    </button>
  );
}

function getPortal(role: UserRole) {
  if (role === "CUSTOMER") {
    return {
      label: "My Orders & Surveys",
      compactLabel: "Orders & Surveys",
      href: "/dashboard/customer",
    };
  }
  if (role === "TECHNICIAN") {
    return { label: "Field Portal", compactLabel: "Field", href: "/admin/field" };
  }
  return { label: "Admin Console", compactLabel: "Admin", href: "/admin" };
}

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

function PortalLink({ role, mobile = false }: { role: UserRole; mobile?: boolean }) {
  const portal = getPortal(role);
  const accessibleLabel = `${portal.label}, level ${ROLE_RANKS[role]} ${roleLabels[role]}`;
  const link = (
    <Link
      aria-label={accessibleLabel}
      className={cn(
        "inline-flex min-w-0 max-w-full items-center justify-center rounded-full border border-brand-border bg-brand-soft px-2.5 py-1.5 text-xs font-semibold text-brand-ink transition hover:border-brand hover:bg-white",
        mobile && "w-full justify-between px-3 py-2 text-sm",
      )}
      href={portal.href}
      title={accessibleLabel}
    >
      <span className="min-w-0 truncate">
        {mobile ? portal.label : portal.compactLabel}
      </span>
    </Link>
  );

  return mobile ? <SheetClose asChild>{link}</SheetClose> : link;
}

function ProfileLink({ mobile = false }: { mobile?: boolean }) {
  const link = (
    <Link
      className={cn(
        "inline-flex items-center justify-center rounded-full border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-brand-border hover:bg-brand-soft hover:text-brand-ink",
        mobile && "w-full",
      )}
      href="/account"
    >
      Profile
    </Link>
  );

  return mobile ? <SheetClose asChild>{link}</SheetClose> : link;
}

function AccountControls({
  role,
  mobile = false,
}: {
  role: UserRole | null;
  mobile?: boolean;
}) {
  if (!role) {
    const signInLink = (
      <Link
        className={cn(
          "inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100",
          mobile && "w-full",
        )}
        href="/login"
      >
        Sign in
      </Link>
    );

    return (
      <>
        {mobile ? <SheetClose asChild>{signInLink}</SheetClose> : signInLink}
        {mobile ? null : (
          <Button asChild size="sm" variant="ghost">
            <Link href="/register">Create account</Link>
          </Button>
        )}
      </>
    );
  }

  const portalLink = <PortalLink mobile={mobile} role={role} />;

  return (
    <>
      {portalLink}
      <ProfileLink mobile={mobile} />
      <SignOutButton compact={mobile} />
    </>
  );
}

export function NavbarClient({
  role,
  settings,
}: {
  role: UserRole | null;
  settings: SiteSettingsData;
}) {
  const pathname = usePathname();
  const [announcementVisible, setAnnouncementVisible] = useState(true);
  const salesPhone = phoneHref(settings.salesPhone);
  const whatsapp = whatsappHref(settings.whatsappNumber);
  const epraDetails = epraLicenseDetails(settings.epraLicenseNumber);

  return (
    <>
      <div className="bg-slate-950 text-slate-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-2 text-xs sm:px-6 lg:px-8">
          {settings.announcementEnabled && announcementVisible ? (
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="hidden size-1.5 rounded-full bg-brand sm:inline-block" />
              <p className="min-w-0 text-slate-200">{settings.announcementText}</p>
              {settings.announcementCtaLabel && settings.announcementCtaHref ? (
                <Link
                  className="font-semibold text-brand hover:text-brand-hover"
                  href={settings.announcementCtaHref}
                >
                  {settings.announcementCtaLabel}
                </Link>
              ) : null}
              <button
                aria-label="Dismiss announcement"
                className="ml-auto rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                onClick={() => setAnnouncementVisible(false)}
                type="button"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </div>
          ) : (
            <span className="hidden sm:block">{settings.tagline}</span>
          )}
          <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2 lg:gap-4">
            {salesPhone ? (
              <a
                className="inline-flex items-center gap-1.5 font-medium text-slate-200 transition hover:text-white"
                href={salesPhone}
              >
                <Phone aria-hidden="true" className="size-3.5 text-brand" />
                <span className="hidden sm:inline">{settings.salesPhone}</span>
                <span className="sm:hidden">Call sales</span>
              </a>
            ) : null}
            {epraDetails ? <span
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-slate-200"
              title={`EPRA: ${epraDetails}`}
            >
              <BadgeCheck aria-hidden="true" className="size-3.5 text-emerald-400" />
              <span>EPRA</span>
              <span className="hidden max-w-40 truncate sm:inline">
                {epraDetails}
              </span>
            </span> : null}
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 text-slate-900 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex min-w-0 max-w-7xl items-center gap-1.5 px-3 py-3 sm:px-6 lg:gap-3 lg:px-8">
          <Link
            aria-label={`${settings.companyName} home`}
            className="flex min-w-0 max-w-[14rem] shrink-0 items-center gap-2.5"
            href="/"
          >
            <BrandLogo
              companyName={settings.companyName}
              logoSubtext={settings.logoSubtext}
              logoUrl={settings.logoUrl}
            />
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 xl:flex 2xl:gap-1"
          >
            {navigationLinks.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={`whitespace-nowrap rounded-full px-1.5 py-2 text-xs font-semibold transition-colors 2xl:px-2.5 2xl:text-[13px] ${
                    isActive
                      ? "bg-brand-soft text-brand-ink"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                  }`}
                  href={item.href}
                  key={item.href}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto hidden min-w-0 items-center gap-1 xl:flex 2xl:gap-1.5">
            <CartTrigger />
            {role ? <PortalLink role={role} /> : <AccountControls role={role} />}
            {role ? <ProfileLink /> : null}
            <Button
              asChild
              className="rounded-full bg-brand px-2.5 text-xs font-bold text-brand-ink shadow-sm hover:bg-brand-hover 2xl:px-3 2xl:text-sm"
              size="sm"
            >
              <Link href="/book-survey">
                Book survey <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </Link>
            </Button>
            {role ? <SignOutButton className="px-2 text-xs 2xl:text-sm" /> : null}
          </div>

          <Sheet>
            <div className="ml-auto flex min-w-0 items-center gap-1.5 xl:hidden">
              <CartTrigger compact />
              <SheetTrigger asChild>
                <Button
                  aria-label="Open navigation menu"
                  className="size-10 rounded-full border-slate-200 text-slate-800"
                  size="icon"
                  variant="outline"
                >
                  <Menu aria-hidden="true" className="size-5" />
                </Button>
              </SheetTrigger>
            </div>
            <SheetContent
              className="w-[min(88vw,24rem)] overflow-y-auto border-l border-slate-200 bg-white p-0 data-[state=open]:animate-[sheet-in_200ms_ease-out] data-[state=closed]:animate-[sheet-out_150ms_ease-in]"
              side="right"
            >
              <SheetHeader className="border-b border-slate-100 bg-slate-50 p-6 pr-14">
                <SheetTitle className="text-left">
                  <BrandLogo
                    companyName={settings.companyName}
                    logoSubtext={settings.logoSubtext}
                    logoUrl={settings.logoUrl}
                  />
                </SheetTitle>
                <SheetDescription className="text-left">
                  {settings.tagline}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-5 p-5">
                <nav aria-label="Mobile navigation" className="grid gap-1">
                  {navigationLinks.map((item) => {
                    const isActive =
                      item.href === "/"
                        ? pathname === "/"
                        : pathname === item.href ||
                          pathname.startsWith(`${item.href}/`);

                    return (
                      <SheetClose asChild key={item.href}>
                        <Link
                          aria-current={isActive ? "page" : undefined}
                          className={`rounded-xl px-4 py-3 text-sm font-semibold transition ${
                            isActive
                              ? "bg-brand-soft text-brand-ink"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                          href={item.href}
                        >
                          {item.label}
                        </Link>
                      </SheetClose>
                    );
                  })}
                </nav>
                <div className="grid gap-2 border-t border-slate-100 pt-4">
                  <SheetClose asChild>
                    <Link
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-brand px-4 py-2.5 text-sm font-bold text-brand-ink hover:bg-brand-hover"
                      href="/book-survey"
                    >
                      Book a site survey{" "}
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    </Link>
                  </SheetClose>
                  <AccountControls mobile role={role} />
                </div>
                {salesPhone || whatsapp ? (
                  <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                    {salesPhone ? (
                      <a
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-700"
                        href={salesPhone}
                      >
                        <Phone aria-hidden="true" className="size-4 text-emerald-700" />
                        Call
                      </a>
                    ) : null}
                    {whatsapp ? (
                      <a
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm font-semibold text-emerald-800"
                        href={whatsapp}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <MessageCircle aria-hidden="true" className="size-4" />
                        WhatsApp
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </header>
    </>
  );
}
