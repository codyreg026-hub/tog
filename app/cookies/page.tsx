import Link from "next/link";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

export default async function CookiesPage() {
  const settings = await getSiteSettingsOrDefault();
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="mb-10">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          Cookies and location
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Cookies and browser features
        </h1>
        <p className="mt-4 max-w-3xl leading-7 text-slate-600">
          This page explains the small amount of browser storage used by{" "}
          {settings.companyName} and when a survey form may use your location.
        </p>
      </header>

      <div className="space-y-8 text-sm leading-7 text-slate-700">
        <section>
          <h2 className="text-lg font-bold text-slate-950">Essential sign-in and preferences</h2>
          <p className="mt-2">
            Sign-in uses an HTTP-only session cookie so the browser can keep
            your account session. A separate preference may remember whether
            you chose a one-day or longer sign-in period. The
            <code className="mx-1 rounded bg-slate-100 px-1 py-0.5">tog_cookie_consent</code>
            choice is saved in a cookie and local storage for up to 180 days.
            It records your selection; it does not itself grant access to
            personal account information.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Cart storage</h2>
          <p className="mt-2">
            Your cart is saved in this browser&apos;s local storage so it can be
            restored when you return. It is not a confirmed order. Checkout
            checks current prices and stock again before creating an order.
            Clearing the cart in the site or clearing browser storage removes
            the saved selection from that device.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Site survey location</h2>
          <p className="mt-2">
            The survey map can search the town or county text you enter using
            OpenStreetMap&apos;s Nominatim service and loads map tiles from
            OpenStreetMap. The browser only requests device geolocation after
            you choose that option and approve the browser prompt. You can
            instead place a map pin yourself. Coordinates are submitted with
            the survey only when you confirm the location on the form.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-950">Analytics and advertising</h2>
          <p className="mt-2">
            The site currently does not load advertising or analytics cookies.
            The “Accept All” and “Essential Only” choices are recorded, but
            currently enable the same essential site functionality. If
            optional tracking is added later, this notice and consent controls
            should be updated first. This preference is separate from the
            privacy-notice acknowledgment recorded when you register, check
            out, or submit a survey; it does not authorize optional tracking.
          </p>
          <p className="mt-2">
            You can also block or remove cookies and local storage through your
            browser settings. Blocking essential cookies may prevent account
            sign-in or other site features from working.
          </p>
        </section>

        <p>
          Read the{" "}
          <Link className="font-medium text-emerald-800 underline underline-offset-4" href="/privacy">
            privacy notice
          </Link>{" "}
          for information about the personal data used for orders and surveys.
        </p>
      </div>
    </main>
  );
}
