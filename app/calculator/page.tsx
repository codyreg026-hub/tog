import type { Prisma } from "@prisma/client";
import { SolarCalculatorClient } from "@/components/calculator/SolarCalculatorClient";
import type {
  CalculatorKit,
  CalculatorProduct,
} from "@/components/calculator/SolarCalculatorClient";
import { prisma } from "@/lib/prisma";
import {
  catalogProductSupportsArchitecture,
  SYSTEM_ARCHITECTURES,
  type SolarSystemArchitecture,
} from "@/lib/solar-calculator";
import { getSolarKitMetrics } from "@/lib/solar-metrics";
import { getSiteSettings } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

function readInverterCapacityKva(
  specifications: Prisma.JsonValue | null,
): number | null {
  if (
    typeof specifications !== "object" ||
    specifications === null ||
    Array.isArray(specifications)
  ) {
    return null;
  }

  const jsonObject = specifications as Prisma.JsonObject;
  for (const key of ["ratedPowerKva", "ratedPowerKw"]) {
    const value = jsonObject[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      return value;
    }
  }
  return null;
}

function readInverterSystemVoltages(
  specifications: Prisma.JsonValue | null,
): {
  systemVoltageV: number | null;
  supportedSystemVoltagesV: number[];
} {
  if (
    typeof specifications !== "object" ||
    specifications === null ||
    Array.isArray(specifications)
  ) {
    return { systemVoltageV: null, supportedSystemVoltagesV: [] };
  }

  const jsonObject = specifications as Prisma.JsonObject;
  const nominalVoltage = jsonObject.nominalBatteryVoltageV;
  const supportedVoltages = jsonObject.supportedBatteryVoltagesV;
  return {
    systemVoltageV:
      typeof nominalVoltage === "number" &&
      Number.isFinite(nominalVoltage) &&
      nominalVoltage > 0
        ? nominalVoltage
        : null,
    supportedSystemVoltagesV: Array.isArray(supportedVoltages)
      ? supportedVoltages.filter(
          (voltage): voltage is number =>
            typeof voltage === "number" &&
            Number.isFinite(voltage) &&
            voltage > 0,
        )
      : [],
  };
}

function readNumberSpecification(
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
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isSolarSystemArchitecture(
  value: string,
): value is SolarSystemArchitecture {
  return SYSTEM_ARCHITECTURES.some((architecture) => architecture.id === value);
}

function readSupportedArchitectures(
  specifications: Prisma.JsonValue | null,
): SolarSystemArchitecture[] | undefined {
  if (
    typeof specifications !== "object" ||
    specifications === null ||
    Array.isArray(specifications)
  ) {
    return undefined;
  }

  const jsonObject = specifications as Prisma.JsonObject;
  const configured = jsonObject.supportedArchitectures;
  if (Array.isArray(configured)) {
    return configured.filter(
      (architecture): architecture is SolarSystemArchitecture =>
        typeof architecture === "string" &&
        isSolarSystemArchitecture(architecture),
    );
  }
  if (typeof jsonObject.systemArchitecture === "string") {
    return isSolarSystemArchitecture(jsonObject.systemArchitecture)
      ? [jsonObject.systemArchitecture]
      : [];
  }
  return undefined;
}

export default async function CalculatorPage() {
  const [productRows, kitRows, siteSettings] = await Promise.all([
    prisma.product.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        sku: true,
        category: true,
        price: true,
        stockCount: true,
        specifications: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.solarKit.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        price: true,
        items: {
          select: {
            productId: true,
            quantity: true,
            product: {
              select: {
                name: true,
                slug: true,
                category: true,
                price: true,
                stockCount: true,
                deletedAt: true,
                specifications: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    getSiteSettings(),
  ]);

  const products: CalculatorProduct[] = productRows.map((product) => {
    const isInverter = product.category.toLowerCase().includes("inverter");
    const systemVoltages = isInverter
      ? readInverterSystemVoltages(product.specifications)
      : { systemVoltageV: null, supportedSystemVoltagesV: [] };

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      category: product.category,
      price: Number(product.price),
      stockCount: product.stockCount,
      inverterCapacityKva: isInverter
        ? readInverterCapacityKva(product.specifications)
        : null,
      solarPanelWatts: readNumberSpecification(
        product.specifications,
        "ratedPowerW",
      ),
      batteryNominalVoltageV: readNumberSpecification(
        product.specifications,
        "nominalVoltageV",
      ),
      batteryCapacityKwh:
        readNumberSpecification(product.specifications, "ratedCapacityKwh") ??
        (() => {
          const batteryVoltageV = readNumberSpecification(
            product.specifications,
            "nominalVoltageV",
          );
          const capacityAh = readNumberSpecification(
            product.specifications,
            "capacityAh",
          );
          return batteryVoltageV !== null && capacityAh !== null
            ? (batteryVoltageV * capacityAh) / 1000
            : null;
        })(),
      batteryUsableDepthOfDischargePercent: readNumberSpecification(
        product.specifications,
        "recommendedDepthOfDischargePercent",
      ),
      mountingPanelCapacity:
        readNumberSpecification(product.specifications, "panelCapacity") ??
        (Number(
          /(\d+)\s*panels?/i.exec(`${product.name} ${product.sku}`)?.[1],
        ) ||
          null),
      cableLengthM:
        readNumberSpecification(product.specifications, "lengthM") ??
        (Number(
          /(\d+(?:\.\d+)?)\s*m\b/i.exec(`${product.name} ${product.sku}`)?.[1],
        ) ||
          null),
      includedPieces: readNumberSpecification(
        product.specifications,
        "includedPieces",
      ),
      hasAcSurgeProtection:
        typeof product.specifications === "object" &&
        product.specifications !== null &&
        !Array.isArray(product.specifications) &&
        product.specifications.acSurgeProtection === true,
      hasDcSurgeProtection:
        typeof product.specifications === "object" &&
        product.specifications !== null &&
        !Array.isArray(product.specifications) &&
        product.specifications.dcSurgeProtection === true,
      includesDcIsolator:
        typeof product.specifications === "object" &&
        product.specifications !== null &&
        !Array.isArray(product.specifications) &&
        product.specifications.dcIsolatorIncluded === true,
      supportedArchitectures: readSupportedArchitectures(
        product.specifications,
      ),
      ...systemVoltages,
    };
  });
  const productsById = new Map(products.map((product) => [product.id, product]));
  const kits: CalculatorKit[] = kitRows.map((kit) => {
    const components = kit.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      name: item.product.name,
      slug: item.product.slug,
      active: item.product.deletedAt === null,
      stockCount: item.product.stockCount,
      unitPriceKes: Number(item.product.price),
    }));
    const metrics = getSolarKitMetrics(kit.items);
    const inverterItems = kit.items.filter((item) =>
      item.product.category.toLowerCase().includes("inverter"),
    );
    const supportedArchitectures = SYSTEM_ARCHITECTURES.flatMap(
      (architecture) =>
        inverterItems.length > 0 &&
        inverterItems.every((item) => {
          const product = productsById.get(item.productId);
          return (
            product !== undefined &&
            catalogProductSupportsArchitecture(product, architecture.id)
          );
        })
          ? [architecture.id]
          : [],
    );
    const inverterCapacity = components.reduce((total, component) => {
      const product = productsById.get(component.productId);
      return (
        total +
        (product?.inverterCapacityKva ?? 0) * component.quantity
      );
    }, 0);

    return {
      id: kit.id,
      name: kit.name,
      slug: kit.slug,
      description: kit.description,
      price: Number(kit.price),
      inverterCapacityKva: inverterCapacity > 0 ? inverterCapacity : null,
      photovoltaicKw: metrics.photovoltaicWatts / 1000,
      usableBatteryKwh: metrics.usableBatteryKwh ?? 0,
      components,
      supportedArchitectures,
    };
  });

  return (
    <SolarCalculatorClient
      kits={kits}
      products={products}
      siteSettings={siteSettings}
    />
  );
}
