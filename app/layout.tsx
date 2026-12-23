import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { CartProvider } from "@/components/cart/CartProvider";
import { CookieConsentBanner } from "@/components/layout/CookieConsentBanner";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsOrDefault();
  return {
    title: {
      default: settings.companyName,
      template: `%s | ${settings.companyName}`,
    },
    description: settings.tagline,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const settings = await getSiteSettingsOrDefault();

  return (
    <html
      lang="en"
      style={{ "--brand": settings.brandColorHex } as CSSProperties}
    >
      <body>
        <ToastProvider>
          <CartProvider>
            <div className="flex min-h-screen min-w-0 flex-col overflow-x-clip bg-slate-50">
              <Navbar settings={settings} />
              <div className="flex-1">{children}</div>
              <Footer settings={settings} />
            </div>
            <CartDrawer />
            <CookieConsentBanner />
          </CartProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
