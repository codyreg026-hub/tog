"use client";

import {
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  CheckCircle2,
  LoaderCircle,
  Navigation,
  ShieldCheck,
} from "lucide-react";
import { z } from "zod";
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
import {
  KENYA_COUNTIES,
  SITE_SURVEY_PROPERTY_LABELS,
  SITE_SURVEY_PROPERTY_TYPES,
  SITE_SURVEY_ROOF_LABELS,
  SITE_SURVEY_ROOF_TYPES,
} from "@/lib/site-surveys";
import type { SurveyCoordinateSource } from "@/lib/site-surveys";
import { SurveyLocationPicker } from "@/components/surveys/SurveyLocationPicker";
import { formatKes } from "@/lib/format";
import type { SiteSettingsData } from "@/lib/site-settings";

type Customer = {
  name: string;
  email: string;
  phone: string;
};

type KitOption = {
  id: string;
  name: string;
  slug: string;
  bundlePrice: number;
  includedItems: {
    name: string;
    category: string;
    quantity: number;
    panelWatts: number | null;
    batteryCapacityKwh: number | null;
    inverterKva: number | null;
  }[];
  inverterKva: number | null;
  batteryKwh: number | null;
  solarKw: number | null;
};

type Prefill = {
  projectTitle: string | null;
  calculatorDesignNotes: string | null;
};

type KitAutoFill = {
  kva: boolean;
  batteryKwh: boolean;
  solarKw: boolean;
};

type SurveyCoordinates = {
  latitude: number | null;
  longitude: number | null;
  coordinateSource: SurveyCoordinateSource;
  gpsAccuracyMeters: number | null;
};

const bookingResponseSchema = z.object({
  bookingReference: z.string().min(1),
  status: z.literal("REQUESTED"),
});
const errorResponseSchema = z.object({ error: z.string() });

const formatNumber = (
  value: number | null | undefined,
  digits = 6,
): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return value.toFixed(digits);
};

function isSundayDate(value: string): boolean {
  return value !== "" && new Date(`${value}T00:00:00.000Z`).getUTCDay() === 0;
}

function firstAvailableSurveyDate(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (date.getUTCDay() === 0) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date.toISOString().slice(0, 10);
}

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return `254${digits.slice(1)}`;
  }
  if (/^[17]\d{8}$/.test(digits)) {
    return `254${digits}`;
  }
  return digits;
}

export function BookSurveyClient({
  customer,
  isLoggedIn,
  kits,
  prefill,
  initialKva,
  initialBatteryKwh,
  initialSolarKw,
  initialKitSlug,
  initialKitAutoFill,
  initialMonthlyBill,
  initialCounty,
  minimumDate,
  siteSettings,
}: {
  customer: Customer | null;
  isLoggedIn: boolean;
  kits: KitOption[];
  prefill: Prefill;
  initialKva: number | null;
  initialBatteryKwh: number | null;
  initialSolarKw: number | null;
  initialKitSlug: string | null;
  initialKitAutoFill: KitAutoFill;
  initialMonthlyBill: number | null;
  initialCounty: (typeof KENYA_COUNTIES)[number] | null;
  minimumDate: string;
  siteSettings: SiteSettingsData;
}) {
  const [customerName, setCustomerName] = useState(customer?.name ?? "");
  const [customerEmail, setCustomerEmail] = useState(customer?.email ?? "");
  const [customerPhone, setCustomerPhone] = useState(customer?.phone ?? "");
  const [county, setCounty] = useState<(typeof KENYA_COUNTIES)[number]>(
    initialCounty ?? KENYA_COUNTIES[0],
  );
  const [townOrEstate, setTownOrEstate] = useState("");
  const [propertyAddress, setPropertyAddress] = useState("");
  const [propertyType, setPropertyType] =
    useState<(typeof SITE_SURVEY_PROPERTY_TYPES)[number]>("RESIDENTIAL");
  const [roofType, setRoofType] =
    useState<(typeof SITE_SURVEY_ROOF_TYPES)[number]>("IRON_SHEETS");
  const [monthlyBillKes, setMonthlyBillKes] = useState(
    formatNumber(initialMonthlyBill, 2),
  );
  const [preferredDate, setPreferredDate] = useState(
    () => firstAvailableSurveyDate(minimumDate),
  );
  const [preferredDateError, setPreferredDateError] = useState("");
  const [recommendedInverterKva, setRecommendedInverterKva] = useState(
    formatNumber(initialKva, 2),
  );
  const [recommendedBatteryKwh, setRecommendedBatteryKwh] = useState(
    formatNumber(initialBatteryKwh, 2),
  );
  const [recommendedSolarKw, setRecommendedSolarKw] = useState(
    formatNumber(initialSolarKw, 2),
  );
  const [preferredKitSlug, setPreferredKitSlug] = useState(
    initialKitSlug ?? "",
  );
  const [kitAutoFill, setKitAutoFill] = useState(initialKitAutoFill);
  const selectedKit = kits.find((kit) => kit.slug === preferredKitSlug);
  const quickCountyOptions = siteSettings.serviceCounties
    .map((serviceCounty) =>
      KENYA_COUNTIES.find(
        (countyOption) =>
          countyOption.toLowerCase() === serviceCounty.toLowerCase() ||
          (serviceCounty.toLowerCase() === "nairobi" &&
            countyOption === "Nairobi City"),
      ),
    )
    .filter(
      (countyOption): countyOption is (typeof KENYA_COUNTIES)[number] =>
        Boolean(countyOption),
    )
    .filter(
      (countyOption, index, counties) =>
        counties.indexOf(countyOption) === index,
    )
    .slice(0, 8);
  const hasPrefilledValues =
    initialKva !== null ||
    initialBatteryKwh !== null ||
    initialSolarKw !== null ||
    initialKitSlug !== null ||
    initialMonthlyBill !== null ||
    initialCounty !== null ||
    Boolean(selectedKit);

  function handlePreferredKitChange(slug: string) {
    setPreferredKitSlug(slug);
    if (slug === "") {
      if (kitAutoFill.kva) {
        setRecommendedInverterKva("");
      }
      if (kitAutoFill.batteryKwh) {
        setRecommendedBatteryKwh("");
      }
      if (kitAutoFill.solarKw) {
        setRecommendedSolarKw("");
      }
      setKitAutoFill({ kva: false, batteryKwh: false, solarKw: false });
      return;
    }

    const kit = kits.find((option) => option.slug === slug);
    if (!kit) {
      return;
    }
    setRecommendedInverterKva(formatNumber(kit.inverterKva, 2));
    setRecommendedBatteryKwh(formatNumber(kit.batteryKwh, 2));
    setRecommendedSolarKw(formatNumber(kit.solarKw, 2));
    setKitAutoFill({ kva: true, batteryKwh: true, solarKw: true });
  }
  const [notes, setNotes] = useState(
    [
      prefill.projectTitle
        ? `I am interested in a system similar to the ${prefill.projectTitle} project.`
        : "",
      prefill.calculatorDesignNotes
        ? `Calculator design: ${prefill.calculatorDesignNotes}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
  );
  const [coordinates, setCoordinates] = useState<SurveyCoordinates>({
    latitude: null,
    longitude: null,
    coordinateSource: "UNVERIFIED",
    gpsAccuracyMeters: null,
  });
  const [errorMessage, setErrorMessage] = useState("");
  const [bookingReference, setBookingReference] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);

  function setMapPin(latitude: number, longitude: number) {
    setCoordinates({
      latitude,
      longitude,
      coordinateSource: "MAP_PIN_SELECTED",
      gpsAccuracyMeters: null,
    });
  }

  function setGpsPin(
    latitude: number,
    longitude: number,
    gpsAccuracyMeters: number,
  ) {
    setCoordinates({
      latitude,
      longitude,
      coordinateSource: "GPS_DEVICE",
      gpsAccuracyMeters,
    });
  }

  function clearPin() {
    setCoordinates({
      latitude: null,
      longitude: null,
      coordinateSource: "UNVERIFIED",
      gpsAccuracyMeters: null,
    });
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    if (preferredDate < minimumDate || isSundayDate(preferredDate)) {
      setErrorMessage(
        isSundayDate(preferredDate)
          ? "Site surveys are available Monday to Saturday; choose a different date."
          : "Preferred date cannot be in the past.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/surveys/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          privacyConsent,
          county,
          townOrEstate,
          propertyAddress,
          propertyType,
          roofType,
          monthlyBillKes: monthlyBillKes === "" ? undefined : Number(monthlyBillKes),
          preferredDate,
          recommendedInverterKva:
            recommendedInverterKva === ""
              ? undefined
              : Number(recommendedInverterKva),
          recommendedBatteryKwh:
            recommendedBatteryKwh === ""
              ? undefined
              : Number(recommendedBatteryKwh),
          recommendedSolarKw:
            recommendedSolarKw === "" ? undefined : Number(recommendedSolarKw),
          preferredKitSlug: preferredKitSlug || undefined,
          notes: notes || undefined,
          latitude: coordinates.latitude,
          longitude: coordinates.longitude,
          coordinateSource: coordinates.coordinateSource,
          gpsAccuracyMeters: coordinates.gpsAccuracyMeters,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const errorResult = errorResponseSchema.safeParse(payload);
        setErrorMessage(
          errorResult.success
            ? errorResult.data.error
            : "Your request could not be submitted. Please review the form and try again.",
        );
        return;
      }
      const result = bookingResponseSchema.safeParse(payload);
      if (!result.success) {
        setErrorMessage("The booking response was invalid. Please contact sales to confirm your request.");
        return;
      }
      setBookingReference(result.data.bookingReference);
    } catch {
      console.error("Unable to submit the site survey request.");
      setErrorMessage("We could not reach the booking service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (bookingReference) {
    const whatsappDigits = toWhatsAppDigits(
      siteSettings.whatsappNumber ||
        siteSettings.supportPhone ||
        siteSettings.salesPhone,
    );
    const whatsappMessage = encodeURIComponent(
      `${siteSettings.companyName} site survey ${bookingReference}. County: ${county}. Preferred date: ${preferredDate}.`,
    );
    const whatsappHref =
      /^\d{10,15}$/.test(whatsappDigits)
        ? `https://wa.me/${whatsappDigits}?text=${whatsappMessage}`
        : null;

    return (
      <Card className="mx-auto max-w-3xl border-emerald-200 bg-white">
        <CardHeader>
          <div className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </div>
          <Badge className="w-fit bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
            Request received · REQUESTED
          </Badge>
          <CardTitle className="text-2xl text-slate-900">
            Your site survey request is in
          </CardTitle>
          <CardDescription>
            We will call to confirm the visit date and arrange access to the site.
          </CardDescription>
          <div className="text-sm text-slate-600">
            {siteSettings.supportPhone ? (
              <p>{siteSettings.supportPhone}</p>
            ) : null}
            {siteSettings.supportEmail ? (
              <p>{siteSettings.supportEmail}</p>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Booking reference
            </p>
            <p className="mt-2 text-2xl font-bold tracking-wide text-slate-900">
              {bookingReference}
            </p>
            <p className="mt-2 text-sm text-slate-600">
              Keep this reference for any follow-up with our team.
            </p>
          </div>
          <div className="flex items-start gap-3 rounded-lg bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">
            <Navigation className="mt-1 size-4 shrink-0" aria-hidden="true" />
            <p>
              A survey coordinator will confirm availability, directions, and
              any site access requirements before dispatch.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {whatsappHref ? (
              <Button asChild className="bg-emerald-700 text-white hover:bg-emerald-800">
                <a href={whatsappHref} rel="noreferrer" target="_blank">
                  Share Reference on WhatsApp
                </a>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href="/track">Track this booking</Link>
            </Button>
            {isLoggedIn && (
              <Button asChild>
                <Link href="/dashboard/customer">Go to My Solar Portal</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/">Return to home</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form className="space-y-6" onSubmit={submitBooking}>
      <Card className="bg-white">
        <CardHeader>
          <CardTitle className="text-xl text-slate-900">Your contact details</CardTitle>
          <CardDescription>
            {customer
              ? "These details are filled in from your account. Change them if someone else will meet the survey team."
              : "No account is needed to request a visit."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name" htmlFor="customerName">
            <Input
              autoComplete="name"
              id="customerName"
              maxLength={191}
              minLength={2}
              onChange={(event) => setCustomerName(event.target.value)}
              required
              value={customerName}
            />
          </Field>
          <Field label="Email address" htmlFor="customerEmail">
            <Input
              autoComplete="email"
              id="customerEmail"
              maxLength={191}
              onChange={(event) => setCustomerEmail(event.target.value)}
              required
              type="email"
              value={customerEmail}
            />
          </Field>
          <Field label="Kenyan mobile number" htmlFor="customerPhone">
            <Input
              autoComplete="tel"
              id="customerPhone"
              onChange={(event) => setCustomerPhone(event.target.value)}
              placeholder="0712 345 678"
              required
              type="tel"
              value={customerPhone}
            />
          </Field>
          <div className="flex items-center gap-2 self-end pb-2 text-xs text-slate-500">
            <ShieldCheck className="size-4 text-emerald-700" aria-hidden="true" />
            Used only to coordinate this survey.
          </div>
        </CardContent>
      </Card>

      <Card className="bg-white">
        <CardHeader>
          <CardTitle className="text-xl text-slate-900">Site and property</CardTitle>
          <CardDescription>
            Give us the county, estate, and directions so the survey team can find the property.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <p className="mb-2 text-sm font-medium text-slate-800">Service counties</p>
            <div className="flex flex-wrap gap-2">
              {quickCountyOptions.map((quickCounty) => (
                <button
                  aria-pressed={county === quickCounty}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    county === quickCounty
                      ? "border-brand bg-brand text-brand-ink"
                      : "border-slate-200 bg-white text-slate-700 hover:border-brand"
                  }`}
                  key={quickCounty}
                  onClick={() => setCounty(quickCounty)}
                  type="button"
                >
                  {quickCounty}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="County" htmlFor="county">
              <select
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                id="county"
                onChange={(event) =>
                  setCounty(event.target.value as (typeof KENYA_COUNTIES)[number])
                }
                required
                value={county}
              >
                {KENYA_COUNTIES.map((kenyaCounty) => (
                  <option key={kenyaCounty} value={kenyaCounty}>
                    {kenyaCounty}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Town / estate / nearest centre" htmlFor="townOrEstate">
              <Input
                id="townOrEstate"
                maxLength={191}
                onChange={(event) => setTownOrEstate(event.target.value)}
                placeholder="e.g. Ruiru, Membley"
                required
                value={townOrEstate}
              />
            </Field>
            <Field label="Property type" htmlFor="propertyType">
              <select
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                id="propertyType"
                onChange={(event) =>
                  setPropertyType(
                    event.target.value as (typeof SITE_SURVEY_PROPERTY_TYPES)[number],
                  )
                }
                value={propertyType}
              >
                {SITE_SURVEY_PROPERTY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {SITE_SURVEY_PROPERTY_LABELS[type]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Roof / mounting type" htmlFor="roofType">
              <select
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                id="roofType"
                onChange={(event) =>
                  setRoofType(
                    event.target.value as (typeof SITE_SURVEY_ROOF_TYPES)[number],
                  )
                }
                value={roofType}
              >
                {SITE_SURVEY_ROOF_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {SITE_SURVEY_ROOF_LABELS[type]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Full property address / directions" htmlFor="propertyAddress" wide>
              <textarea
                autoComplete="street-address"
                className="min-h-24 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                id="propertyAddress"
                maxLength={2000}
                onChange={(event) => setPropertyAddress(event.target.value)}
                placeholder="Estate, road, building, gate instructions, or nearby landmark"
                required
                value={propertyAddress}
              />
            </Field>
          </div>
          <SurveyLocationPicker
            coordinates={coordinates}
            county={county}
            onClearPin={clearPin}
            onGpsPin={setGpsPin}
            onMapPin={setMapPin}
            townOrEstate={townOrEstate}
          />
        </CardContent>
      </Card>

      <Card className="bg-white">
        <CardHeader>
          <CardTitle className="text-xl text-slate-900">Energy use and visit date</CardTitle>
          <CardDescription>
            Add your KPLC bill or calculator figures if you have them. We can review these during the visit.
          </CardDescription>
          {hasPrefilledValues ? (
            <Badge className="mt-2 w-fit" variant="outline">
              Pre-filled from calculator / kit
              {selectedKit
                ? ` · ${selectedKit.name} (${formatKes(selectedKit.bundlePrice)})`
                : ""}
            </Badge>
          ) : null}
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Monthly KPLC bill (KES)" htmlFor="monthlyBillKes">
            <Input
              id="monthlyBillKes"
              min="0"
              onChange={(event) => setMonthlyBillKes(event.target.value)}
              placeholder="e.g. 15000"
              step="0.01"
              type="number"
              value={monthlyBillKes}
            />
          </Field>
          <Field label="Preferred survey date" htmlFor="preferredDate">
            <div>
              <Input
                aria-describedby={
                  preferredDateError ? "preferredDate-error" : undefined
                }
                aria-invalid={Boolean(preferredDateError)}
                id="preferredDate"
                min={minimumDate}
                onChange={(event) => {
                  const value = event.target.value;
                  setPreferredDate(value);
                  setPreferredDateError(
                    isSundayDate(value)
                      ? "Site surveys are available Monday to Saturday."
                      : "",
                  );
                }}
                required
                type="date"
                value={preferredDate}
              />
              {preferredDateError ? (
                <p
                  className="mt-1 text-xs text-rose-700"
                  id="preferredDate-error"
                  role="alert"
                >
                  {preferredDateError}
                </p>
              ) : null}
            </div>
          </Field>
          <Field label="Recommended inverter (kVA)" htmlFor="recommendedInverterKva">
            <Input
              id="recommendedInverterKva"
              min="0.01"
              onChange={(event) => {
                setRecommendedInverterKva(event.target.value);
                setKitAutoFill((current) => ({ ...current, kva: false }));
              }}
              placeholder="From the solar calculator"
              step="0.01"
              type="number"
              value={recommendedInverterKva}
            />
          </Field>
          <Field label="Recommended battery bank (kWh)" htmlFor="recommendedBatteryKwh">
            <Input
              id="recommendedBatteryKwh"
              min="0.01"
              onChange={(event) => {
                setRecommendedBatteryKwh(event.target.value);
                setKitAutoFill((current) => ({
                  ...current,
                  batteryKwh: false,
                }));
              }}
              placeholder="From the solar calculator"
              step="0.01"
              type="number"
              value={recommendedBatteryKwh}
            />
          </Field>
          <Field label="Recommended solar array (kW)" htmlFor="recommendedSolarKw">
            <Input
              id="recommendedSolarKw"
              min="0.01"
              onChange={(event) => {
                setRecommendedSolarKw(event.target.value);
                setKitAutoFill((current) => ({ ...current, solarKw: false }));
              }}
              placeholder="From the solar calculator"
              step="0.01"
              type="number"
              value={recommendedSolarKw}
            />
          </Field>
          <Field label="Preferred pre-built kit" htmlFor="preferredKitSlug">
            <select
              className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              id="preferredKitSlug"
              onChange={(event) => handlePreferredKitChange(event.target.value)}
              value={preferredKitSlug}
            >
              <option value="">None / Custom engineered system</option>
              {kits.map((kit) => (
                <option key={kit.id} value={kit.slug}>
                  {kit.name}
                </option>
              ))}
            </select>
          </Field>
          {prefill.projectTitle && (
            <p className="text-xs text-slate-500 sm:col-span-2">
              Inspired by: {prefill.projectTitle}
            </p>
          )}
          <Field label="Additional notes (optional)" htmlFor="notes" wide>
            <textarea
              className="min-h-24 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              id="notes"
              maxLength={5000}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Loads to prioritize, access constraints, pump depth, or questions for the engineer"
              value={notes}
            />
          </Field>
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
          . I consent to the use of my contact and property details to arrange
          the survey, including the exact map pin or device GPS coordinates if
          I choose to submit them.
        </span>
      </label>

      {errorMessage && (
        <p
          aria-live="assertive"
          className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
          role="alert"
        >
          {errorMessage}
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-slate-500">
          Coordinates are optional; county, town, and a usable address are required.
        </p>
        <Button
          className="bg-brand text-brand-ink hover:bg-brand-hover"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? (
            <>
              <LoaderCircle className="animate-spin" aria-hidden="true" />
              Sending request…
            </>
          ) : (
            "Request Site Survey"
          )}
        </Button>
      </div>
    </form>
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
      <label
        className="mb-1.5 block text-sm font-medium text-slate-800"
        htmlFor={htmlFor}
      >
        {label}
      </label>
      {children}
    </div>
  );
}
