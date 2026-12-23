"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const COOKIE_NAME = "tog_cookie_consent";
const COOKIE_MAX_AGE_SECONDS = 15_552_000;

type ConsentChoice = "all" | "essential";

function isConsentChoice(value: string | null): value is ConsentChoice {
  return value === "all" || value === "essential";
}

function readConsentCookie(): string | null {
  const consent = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  return consent?.slice(COOKIE_NAME.length + 1) ?? null;
}

function hasSavedConsent(): boolean {
  if (isConsentChoice(readConsentCookie())) {
    return true;
  }
  try {
    return isConsentChoice(window.localStorage.getItem(COOKIE_NAME));
  } catch {
    console.error("Unable to read cookie consent from local storage.");
    return false;
  }
}

export function CookieConsentBanner() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setIsVisible(!hasSavedConsent());
  }, []);

  function saveConsent(choice: ConsentChoice) {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    setIsVisible(false);
    document.cookie = `${COOKIE_NAME}=${choice}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
    try {
      window.localStorage.setItem(COOKIE_NAME, choice);
    } catch {
      console.error("Unable to save cookie consent to local storage.");
    }
  }

  if (!isVisible) {
    return null;
  }

  return (
    <aside
      aria-labelledby="cookie-consent-heading"
      aria-live="polite"
      className="fixed inset-x-0 bottom-0 z-[100] border-t border-slate-200 bg-white/95 shadow-[0_-8px_32px_rgba(15,23,42,0.12)] backdrop-blur print:hidden"
      role="region"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="max-w-3xl">
          <h2
            className="text-sm font-bold text-slate-950"
            id="cookie-consent-heading"
          >
            Cookie &amp; Privacy Notice
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            We use essential cookies for sign-in, your shopping cart, and secure
            site-survey location features. We do not use advertising or
            analytics cookies. Read our{" "}
            <Link className="font-medium underline underline-offset-2" href="/cookies">
              cookie details
            </Link>{" "}
            and{" "}
            <Link className="font-medium underline underline-offset-2" href="/privacy">
              privacy notice
            </Link>
            . Optional analytics and advertising cookies are not currently used.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <button
            className="h-10 rounded-md border border-slate-300 px-4 text-sm font-medium text-slate-800 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            onClick={() => saveConsent("essential")}
            type="button"
          >
            Essential Only
          </button>
          <button
            className="h-10 rounded-md bg-brand px-4 text-sm font-semibold text-brand-ink transition hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            onClick={() => saveConsent("all")}
            type="button"
          >
            Accept All
          </button>
        </div>
      </div>
    </aside>
  );
}
