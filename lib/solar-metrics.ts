import type { Prisma } from "@prisma/client";
import {
  LEAD_ACID_USABLE_DEPTH_OF_DISCHARGE,
  LIFEPO4_USABLE_DEPTH_OF_DISCHARGE,
} from "@/lib/solar-calculator";

export type SolarKitMetricItem = {
  quantity: number;
  product: {
    category: string;
    specifications: Prisma.JsonValue | null;
  };
};

function readNumber(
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
  return typeof value === "number" ? value : null;
}

function readString(
  specifications: Prisma.JsonValue | null,
  key: string,
): string | null {
  if (
    typeof specifications !== "object" ||
    specifications === null ||
    Array.isArray(specifications)
  ) {
    return null;
  }

  const value = specifications[key];
  return typeof value === "string" ? value : null;
}

export function getSolarKitMetrics(items: SolarKitMetricItem[]) {
  let photovoltaicWatts = 0;
  let inverterKva = 0;
  let nominalBatteryKwh = 0;
  let usableBatteryKwh = 0;
  let hasBattery = false;
  let hasInverter = false;

  for (const item of items) {
    const { category, specifications } = item.product;

    if (category === "Solar Panels") {
      photovoltaicWatts +=
        (readNumber(specifications, "ratedPowerW") ?? 0) * item.quantity;
    }

    if (category === "Inverters") {
      const capacity =
        readNumber(specifications, "ratedPowerKva") ??
        readNumber(specifications, "ratedPowerKw");
      if (capacity !== null) {
        inverterKva += capacity * item.quantity;
        hasInverter = true;
      }
    }

    if (category === "Batteries") {
      const voltage = readNumber(specifications, "nominalVoltageV");
      const capacity = readNumber(specifications, "capacityAh");
      if (voltage !== null && capacity !== null) {
        const nominalKwh =
          readNumber(specifications, "ratedCapacityKwh") ??
          (voltage * capacity) / 1000;
        const defaultDepthOfDischarge =
          readString(specifications, "chemistry")?.toLowerCase().includes("lifepo4")
            ? LIFEPO4_USABLE_DEPTH_OF_DISCHARGE * 100
            : LEAD_ACID_USABLE_DEPTH_OF_DISCHARGE * 100;
        const depthOfDischargePercent =
          readNumber(specifications, "recommendedDepthOfDischargePercent") ??
          defaultDepthOfDischarge;
        nominalBatteryKwh += nominalKwh * item.quantity;
        usableBatteryKwh +=
          nominalKwh *
          (depthOfDischargePercent / 100) *
          item.quantity;
        hasBattery = true;
      }
    }
  }

  const estimatedAutonomyHours = hasBattery
    ? (usableBatteryKwh * 0.9) / 0.5
    : null;

  return {
    photovoltaicWatts,
    inverterKva: hasInverter ? inverterKva : null,
    nominalBatteryKwh: hasBattery ? nominalBatteryKwh : null,
    usableBatteryKwh: hasBattery ? usableBatteryKwh : null,
    estimatedAutonomyHours,
  };
}
