import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/site-settings";
import { KENYA_COUNTIES } from "@/lib/kenya-counties";
import { getKenyanDateString } from "@/lib/site-surveys";
import { BookSurveyClient } from "@/components/surveys/BookSurveyClient";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

type KitItemForPrefill = {
  quantity: number;
  product: {
    name: string;
    category: string;
    specifications: Prisma.JsonValue | null;
  };
};

type KitItemPrefill = {
  name: string;
  category: string;
  quantity: number;
  panelWatts: number | null;
  batteryCapacityKwh: number | null;
  inverterKva: number | null;
};

type KitPrefill = {
  id: string;
  name: string;
  slug: string;
  bundlePrice: number;
  includedItems: KitItemPrefill[];
  inverterKva: number | null;
  batteryKwh: number | null;
  solarKw: number | null;
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function getSpecificationNumber(
  specifications: Prisma.JsonValue | null,
  key: string,
): number | null {
  if (
    typeof specifications !== "object" ||
    specifications === null ||
    Array.isArray(specifications)
  ) {
    return null;
  }
  const value = specifications[key];
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function firstPositive(...values: (number | null)[]): number | null {
  return values.find((value) => value !== null && value > 0) ?? null;
}

function parseCapacity(name: string, unit: "W" | "kWh" | "inverter"): number | null {
  const pattern =
    unit === "W"
      ? /(\d+(?:\.\d+)?)\s*w(?:att)?\b/i
      : unit === "kWh"
        ? /(\d+(?:\.\d+)?)\s*kwh\b/i
        : /(\d+(?:\.\d+)?)\s*k(?:va|w)\b/i;
  const match = pattern.exec(name);
  if (!match) {
    return null;
  }
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function getBatteryCapacityKwh(item: KitItemForPrefill): number | null {
  const { name, specifications } = item.product;
  const ratedCapacityKwh = getSpecificationNumber(
    specifications,
    "ratedCapacityKwh",
  );
  const namedCapacityKwh = parseCapacity(name, "kWh");
  if (ratedCapacityKwh ?? namedCapacityKwh) {
    return ratedCapacityKwh ?? namedCapacityKwh;
  }

  const capacityAh = getSpecificationNumber(specifications, "capacityAh");
  const nominalVoltageV = getSpecificationNumber(
    specifications,
    "nominalVoltageV",
  );
  if (capacityAh && nominalVoltageV) {
    return (capacityAh * nominalVoltageV) / 1000;
  }

  const leadAcidMatch = /(\d+(?:\.\d+)?)\s*ah.*?(\d+(?:\.\d+)?)\s*v/i.exec(
    name,
  );
  return leadAcidMatch
    ? (Number(leadAcidMatch[1]) * Number(leadAcidMatch[2])) / 1000
    : null;
}

function serializeKit(kit: {
  id: string;
  name: string;
  slug: string;
  price: Prisma.Decimal;
  items: KitItemForPrefill[];
}): KitPrefill {
  let totalPanelWatts = 0;
  let totalBatteryKwh = 0;
  let inverterKva = parseCapacity(kit.name, "inverter");

  const includedItems = kit.items.map((item) => {
    const { name, category, specifications } = item.product;
    const panelWatts =
      category === "Solar Panels"
        ? firstPositive(
            getSpecificationNumber(specifications, "ratedPowerW"),
            parseCapacity(name, "W"),
          )
        : null;
    const batteryCapacityKwh =
      category === "Batteries" ? getBatteryCapacityKwh(item) : null;
    const itemInverterKva =
      category === "Inverters"
        ? firstPositive(
            getSpecificationNumber(specifications, "ratedPowerKva"),
            getSpecificationNumber(specifications, "ratedPowerKw"),
            parseCapacity(name, "inverter"),
          )
        : null;

    if (panelWatts !== null) {
      totalPanelWatts += panelWatts * item.quantity;
    }
    if (batteryCapacityKwh !== null) {
      totalBatteryKwh += batteryCapacityKwh * item.quantity;
    }
    inverterKva ??= itemInverterKva;

    return {
      name,
      category,
      quantity: item.quantity,
      panelWatts,
      batteryCapacityKwh,
      inverterKva: itemInverterKva,
    };
  });

  return {
    id: kit.id,
    name: kit.name,
    slug: kit.slug,
    bundlePrice: Number(kit.price),
    includedItems,
    inverterKva,
    batteryKwh: totalBatteryKwh > 0 ? totalBatteryKwh : null,
    solarKw:
      totalPanelWatts > 0
        ? Number((totalPanelWatts / 1000).toFixed(2))
        : null,
  };
}

function positiveNumberParam(
  value: string | string[] | undefined,
  max: number,
): number | null {
  const raw = firstParam(value);
  if (!raw || !/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= max ? parsed : null;
}

function nonNegativeNumberParam(
  value: string | string[] | undefined,
  max: number,
): number | null {
  const raw = firstParam(value);
  if (!raw || !/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= max ? parsed : null;
}

function getProjectBatteryKwh(value: Prisma.JsonValue | null): number | null {
  if (!Array.isArray(value)) {
    return null;
  }
  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      continue;
    }
    if (typeof item.name !== "string" || !/battery/i.test(item.name)) {
      continue;
    }
    if (typeof item.capacity !== "string") {
      continue;
    }
    const match = /(\d+(?:\.\d+)?)\s*kwh/i.exec(item.capacity);
    if (match) {
      const capacity = Number(match[1]);
      return Number.isFinite(capacity) && capacity > 0 ? capacity : null;
    }
  }
  return null;
}

export default async function BookSurveyPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const requestHeaders = await headers();
  const projectSlug = firstParam(params.project);
  const requestedKitSlug = [
    firstParam(params.preferredKit),
    firstParam(params.preferredKitSlug),
    firstParam(params.kit),
    firstParam(params.kitSlug),
  ]
    .find((slug) => slug?.trim())
    ?.trim() ?? "";
  const [session, databaseKits, project, siteSettings] = await Promise.all([
    auth.api.getSession({ headers: requestHeaders }),
    prisma.solarKit.findMany({
      where: { deletedAt: null },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        price: true,
        items: {
          select: {
            quantity: true,
            product: {
              select: {
                name: true,
                category: true,
                specifications: true,
              },
            },
          },
        },
      },
    }),
    projectSlug
      ? prisma.installationCaseStudy.findUnique({
          where: { slug: projectSlug },
          select: {
            title: true,
            systemSizeKw: true,
            systemSizeKva: true,
            installedEquipment: true,
          },
        })
      : Promise.resolve(null),
    getSiteSettings(),
  ]);
  const kits = databaseKits.map(serializeKit);
  const selectedKit =
    kits.find((kit) => kit.slug === requestedKitSlug) ?? null;
  const user = session
    ? await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { name: true, email: true, phone: true, isActive: true },
      })
    : null;
  const initialCountyParam = firstParam(params.county);
  const requestedCounty =
    KENYA_COUNTIES.find((county) => county === initialCountyParam) ?? null;
  const serviceCountyOptions = siteSettings.serviceCounties
    .map((serviceCounty) =>
      KENYA_COUNTIES.find(
        (county) =>
          county.toLowerCase() === serviceCounty.toLowerCase() ||
          (serviceCounty.toLowerCase() === "nairobi" &&
            county === "Nairobi City"),
      ),
    )
    .filter((county): county is (typeof KENYA_COUNTIES)[number] => Boolean(county))
    .filter((county, index, counties) => counties.indexOf(county) === index);
  const initialCounty =
    requestedCounty ?? serviceCountyOptions[0] ?? KENYA_COUNTIES[0];
  const queryKva = positiveNumberParam(params.kva, 9999.99);
  const queryBatteryKwh = positiveNumberParam(params.batteryKwh, 999_999.99);
  const querySolarKw = positiveNumberParam(params.solarKw, 999_999.99);
  const initialKva =
    queryKva ??
    selectedKit?.inverterKva ??
    (project?.systemSizeKva ? Number(project.systemSizeKva) : null);
  const initialBatteryKwh =
    queryBatteryKwh ??
    selectedKit?.batteryKwh ??
    (project ? getProjectBatteryKwh(project.installedEquipment) : null);
  const initialSolarKw =
    querySolarKw ??
    selectedKit?.solarKw ??
    (project ? Number(project.systemSizeKw) : null);
  const initialKitSlug = selectedKit?.slug ?? null;
  const initialKitAutoFill = {
    kva: queryKva === null && selectedKit?.inverterKva != null,
    batteryKwh:
      queryBatteryKwh === null && selectedKit?.batteryKwh != null,
    solarKw: querySolarKw === null && selectedKit?.solarKw != null,
  };
  const initialMonthlyBill = nonNegativeNumberParam(
    params.monthlyBill,
    99_999_999.99,
  );
  const prefill = {
    projectTitle: project?.title ?? null,
    calculatorDesignNotes:
      firstParam(params.designNotes)?.slice(0, 3500) ?? null,
  };
  return (
    <main className="min-h-[70vh] bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-ink">
            Site visit
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Book a site survey
          </h1>
          <p className="mt-3 text-slate-600">
            Tell us where the system will go and when you are available. We will
            call to confirm the visit.
          </p>
        </div>
        <BookSurveyClient
          customer={
            user?.isActive
              ? { name: user.name, email: user.email, phone: user.phone ?? "" }
              : null
          }
          isLoggedIn={Boolean(user?.isActive)}
          kits={kits}
          minimumDate={getKenyanDateString()}
          prefill={prefill}
          initialKva={initialKva}
          initialBatteryKwh={initialBatteryKwh}
          initialSolarKw={initialSolarKw}
          initialKitSlug={initialKitSlug}
          initialKitAutoFill={initialKitAutoFill}
          initialMonthlyBill={initialMonthlyBill}
          initialCounty={initialCounty}
          siteSettings={siteSettings}
        />
      </div>
    </main>
  );
}
