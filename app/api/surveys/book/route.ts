import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  createSurveyConsentFields,
  privacyAcknowledgementSchema,
} from "@/lib/customer-privacy";
import { kenyanPhoneSchema } from "@/lib/mpesa";
import { kenyaCountySchema } from "@/lib/kenya-counties";
import {
  KENYA_COORDINATE_BOUNDS,
  COORDINATE_SOURCES,
  SITE_SURVEY_PROPERTY_TYPES,
  SITE_SURVEY_ROOF_TYPES,
  getKenyanDateString,
} from "@/lib/site-surveys";
import { prisma } from "@/lib/prisma";
import { rateLimitResponse } from "@/lib/rate-limit";
import { notifySurveyBooked } from "@/lib/notifications";

export const runtime = "nodejs";

function isValidDateOnly(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isSundayDate(value: string): boolean {
  return new Date(`${value}T00:00:00.000Z`).getUTCDay() === 0;
}

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid preferred survey date.")
  .refine(isValidDateOnly, "Choose a valid preferred survey date.")
  .refine(
    (value) => value >= getKenyanDateString(),
    "Preferred date cannot be in the past.",
  )
  .refine(
    (value) => !isSundayDate(value),
    "Site surveys are available Monday to Saturday; choose a different date.",
  );

const surveySchema = z
  .object({
    customerName: z.string().trim().min(2).max(191),
    customerEmail: z
      .string()
      .trim()
      .email()
      .max(191)
      .transform((email) => email.toLowerCase()),
    customerPhone: kenyanPhoneSchema,
    privacyConsent: privacyAcknowledgementSchema,
    county: kenyaCountySchema,
    townOrEstate: z.string().trim().min(2).max(191),
    propertyAddress: z.string().trim().min(5).max(2000),
    propertyType: z.enum(SITE_SURVEY_PROPERTY_TYPES),
    roofType: z.enum(SITE_SURVEY_ROOF_TYPES),
    monthlyBillKes: z.number().finite().min(0).max(99_999_999.99).optional(),
    preferredDate: dateOnlySchema,
    recommendedInverterKva: z.number().finite().positive().max(9999.99).optional(),
    recommendedBatteryKwh: z.number().finite().positive().max(999_999.99).optional(),
    recommendedSolarKw: z.number().finite().positive().max(999_999.99).optional(),
    preferredKitSlug: z
      .string()
      .trim()
      .min(1)
      .max(191)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    notes: z.string().trim().max(5000).optional(),
    latitude: z
      .number()
      .finite()
      .min(KENYA_COORDINATE_BOUNDS.minLatitude)
      .max(KENYA_COORDINATE_BOUNDS.maxLatitude)
      .nullable()
      .optional(),
    longitude: z
      .number()
      .finite()
      .min(KENYA_COORDINATE_BOUNDS.minLongitude)
      .max(KENYA_COORDINATE_BOUNDS.maxLongitude)
      .nullable()
      .optional(),
    coordinateSource: z.enum(COORDINATE_SOURCES).default("UNVERIFIED"),
    gpsAccuracyMeters: z.number().int().positive().max(100_000).nullable().optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const hasLatitude = typeof value.latitude === "number";
    const hasLongitude = typeof value.longitude === "number";
    const hasCoordinates = hasLatitude && hasLongitude;
    if (hasLatitude !== hasLongitude) {
      context.addIssue({
        code: "custom",
        message: "Provide both map coordinates, or leave both blank.",
        path: ["latitude"],
      });
    }
    if (value.coordinateSource === "UNVERIFIED") {
      if (hasLatitude || hasLongitude || value.gpsAccuracyMeters != null) {
        context.addIssue({
          code: "custom",
          message:
            "Unverified address-only bookings cannot include coordinates or GPS accuracy.",
          path: ["coordinateSource"],
        });
      }
      return;
    }
    if (!hasCoordinates) {
      context.addIssue({
        code: "custom",
        message: "A verified coordinate source requires both latitude and longitude.",
        path: ["latitude"],
      });
    }
    if (
      value.coordinateSource === "GPS_DEVICE" &&
      typeof value.gpsAccuracyMeters !== "number"
    ) {
      context.addIssue({
        code: "custom",
        message: "GPS-selected coordinates require a device accuracy reading.",
        path: ["gpsAccuracyMeters"],
      });
    }
    if (
      value.coordinateSource === "MAP_PIN_SELECTED" &&
      value.gpsAccuracyMeters != null
    ) {
      context.addIssue({
        code: "custom",
        message: "Map-selected coordinates cannot include GPS accuracy.",
        path: ["gpsAccuracyMeters"],
      });
    }
  });

function makeBookingReference(): string {
  return `SUR-${Date.now().toString(36).toUpperCase()}-${randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;
}

function decimal(value: number, scale: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(scale));
}

export async function POST(request: Request) {
  const limited = rateLimitResponse(request, "survey-booking", {
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });
  if (limited) {
    return limited;
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = surveySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid site survey details." },
      { status: 400 },
    );
  }

  try {
    const data = parsed.data;
    if (data.preferredKitSlug) {
      const kit = await prisma.solarKit.findFirst({
        where: { slug: data.preferredKitSlug, deletedAt: null },
        select: { id: true },
      });
      if (!kit) {
        return NextResponse.json(
          { error: "The selected solar kit is no longer available." },
          { status: 400 },
        );
      }
    }

    const session = await auth.api.getSession({ headers: await headers() });
    let customerId: string | null = null;
    if (session) {
      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, isActive: true },
      });
      if (!user || !user.isActive) {
        return NextResponse.json(
          { error: "This account is inactive and cannot book a site survey." },
          { status: 403 },
        );
      }
      customerId = user.id;
    }

    const consentedAt = new Date();
    const booking = await prisma.siteSurveyBooking.create({
      data: {
        bookingReference: makeBookingReference(),
        customerId,
        ...createSurveyConsentFields(
          consentedAt,
          data.coordinateSource !== "UNVERIFIED",
        ),
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerPhone: data.customerPhone,
        county: data.county,
        townOrEstate: data.townOrEstate,
        propertyAddress: data.propertyAddress,
        propertyType: data.propertyType,
        roofType: data.roofType,
        monthlyBillKes:
          data.monthlyBillKes === undefined
            ? null
            : decimal(data.monthlyBillKes, 2),
        preferredDate: new Date(`${data.preferredDate}T00:00:00.000Z`),
        recommendedInverterKva:
          data.recommendedInverterKva === undefined
            ? null
            : decimal(data.recommendedInverterKva, 2),
        recommendedBatteryKwh:
          data.recommendedBatteryKwh === undefined
            ? null
            : decimal(data.recommendedBatteryKwh, 2),
        recommendedSolarKw:
          data.recommendedSolarKw === undefined
            ? null
            : decimal(data.recommendedSolarKw, 2),
        preferredKitSlug: data.preferredKitSlug ?? null,
        notes: data.notes || null,
        latitude:
          data.latitude == null ? null : decimal(data.latitude, 7),
        longitude:
          data.longitude == null ? null : decimal(data.longitude, 7),
        coordinateSource: data.coordinateSource,
        gpsAccuracyMeters: data.gpsAccuracyMeters ?? null,
        status: "REQUESTED",
      },
      select: { bookingReference: true, status: true },
    });

    await notifySurveyBooked({
      name: data.customerName,
      email: data.customerEmail,
      phone: data.customerPhone,
      surveyNumber: booking.bookingReference,
      preferredDate: data.preferredDate,
      county: data.county,
      townOrEstate: data.townOrEstate,
    });

    return NextResponse.json(
      {
        bookingReference: booking.bookingReference,
        status: booking.status,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    console.error("Unable to create site survey booking.", error);
    return NextResponse.json(
      { error: "We could not submit your survey request. Please try again or contact sales." },
      { status: 500 },
    );
  }
}
