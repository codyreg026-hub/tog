export const DEFAULT_TARIFF_KES_PER_KWH = 28;
export const KENYA_PEAK_SUN_HOURS = 5.2;
export const PV_SYSTEM_EFFICIENCY = 0.78;
export const PV_RECHARGE_WEATHER_MARGIN = 1.15;
export const PV_BATTERY_RECHARGE_FACTOR = 0.85;
export const LIFEPO4_USABLE_DEPTH_OF_DISCHARGE = 0.8;
export const LEAD_ACID_USABLE_DEPTH_OF_DISCHARGE = 0.5;
export const BATTERY_MODULE_CAPACITY_KWH = 5.12;
export const SOLAR_PANEL_CAPACITY_WATTS = 550;
export const INVERTER_POWER_FACTOR = 0.8;
const SOLAR_CABLE_ALLOWANCE_METERS_PER_PANEL = 20;
export const DEFAULT_NIGHT_WINDOW_HOURS = 12;
export const DEFAULT_BACKUP_AUTONOMY_HOURS = 12;
export const BOS_SIZING_MARGIN = 1.25;
export const SOLAR_PANEL_ROOF_AREA_M2 = 2.6;

export const SOLAR_RESOURCE_PROFILES = [
  {
    id: "PSH_52",
    label: "Typical resource profile (5.2 peak sun hours)",
    peakSunHours: 5.2,
  },
  {
    id: "PSH_47",
    label: "Conservative resource profile (4.7 peak sun hours)",
    peakSunHours: 4.7,
  },
  {
    id: "PSH_55",
    label: "Higher resource profile (5.5 peak sun hours)",
    peakSunHours: 5.5,
  },
  {
    id: "PSH_56",
    label: "Higher resource profile (5.6 peak sun hours)",
    peakSunHours: 5.6,
  },
  {
    id: "PSH_60",
    label: "Very high resource profile (6.0 peak sun hours)",
    peakSunHours: 6,
  },
] as const;

export type SolarResourceProfileId =
  (typeof SOLAR_RESOURCE_PROFILES)[number]["id"];

export const SYSTEM_ARCHITECTURES = [
  {
    id: "HYBRID_BACKUP",
    label: "Hybrid Backup",
    description: "Solar + LiFePO₄ battery + KPLC grid/generator",
  },
  {
    id: "OFF_GRID",
    label: "Off-Grid",
    description: "100% autonomous solar + larger battery reserve (1.25× autonomy)",
  },
  {
    id: "GRID_TIE_SAVINGS",
    label: "Grid-Tie Savings",
    description:
      "Daytime KPLC bill offset only; sizes PV and a grid-tie inverter for daytime loads (0 kWh battery)",
  },
] as const;

export type SolarSystemArchitecture =
  (typeof SYSTEM_ARCHITECTURES)[number]["id"];

export const SURGE_CATEGORY_FACTORS = {
  ELECTRONIC: 1,
  RESISTIVE: 1,
  INVERTER_MOTOR: 1.5,
  COMPRESSOR: 2.5,
  MOTOR: 3,
} as const;

export type ApplianceSurgeCategory = keyof typeof SURGE_CATEGORY_FACTORS;

export type SolarAppliancePreset = {
  id: string;
  name: string;
  watts: number;
  daytimeHours: number;
  nighttimeBackupHours: number;
  surgeFactor: number;
  surgeCategory: ApplianceSurgeCategory;
  dutyCycle: number;
};

function withDefaultDutyCycle(
  preset: Omit<SolarAppliancePreset, "dutyCycle"> & { dutyCycle?: number },
): SolarAppliancePreset {
  return { ...preset, dutyCycle: preset.dutyCycle ?? 1 };
}

const APPLIANCE_PRESET_BASES = {
  ELECTRONICS_LIGHTING: [
    {
      id: "smart-tv",
      name: 'Smart TV (32"-65" LED/OLED)',
      watts: 130,
      daytimeHours: 3,
      nighttimeBackupHours: 2,
      surgeFactor: 1,
      surgeCategory: "ELECTRONIC",
    },
    {
      id: "led-lighting-circuit",
      name: "LED Lighting Circuit",
      watts: 60,
      daytimeHours: 4,
      nighttimeBackupHours: 5,
      surgeFactor: 1,
      surgeCategory: "ELECTRONIC",
    },
    {
      id: "wifi-router-ont",
      name: "Wi-Fi Router & ONT",
      watts: 25,
      daytimeHours: 12,
      nighttimeBackupHours: 12,
      surgeFactor: 1,
      surgeCategory: "ELECTRONIC",
    },
    {
      id: "laptop-workstation",
      name: "Laptop / Workstation",
      watts: 65,
      daytimeHours: 6,
      nighttimeBackupHours: 2,
      surgeFactor: 1,
      surgeCategory: "ELECTRONIC",
    },
    {
      id: "security-floodlights",
      name: "Security Floodlights",
      watts: 100,
      daytimeHours: 0,
      nighttimeBackupHours: 8,
      surgeFactor: 1,
      surgeCategory: "RESISTIVE",
    },
  ],
  COOLING_MOTORS: [
    {
      id: "refrigerator-fridge-freezer",
      name: "Refrigerator / Fridge-Freezer",
      watts: 180,
      daytimeHours: 8,
      nighttimeBackupHours: 12,
      surgeFactor: 2.5,
      surgeCategory: "COMPRESSOR",
      dutyCycle: 0.4,
    },
    {
      id: "deep-chest-freezer",
      name: "Deep Chest Freezer",
      watts: 250,
      daytimeHours: 10,
      nighttimeBackupHours: 12,
      surgeFactor: 2.5,
      surgeCategory: "COMPRESSOR",
      dutyCycle: 0.45,
    },
    {
      id: "ceiling-standing-fan",
      name: "Ceiling / Standing Fan",
      watts: 75,
      daytimeHours: 5,
      nighttimeBackupHours: 6,
      surgeFactor: 2,
      surgeCategory: "MOTOR",
    },
    {
      id: "inverter-air-conditioner",
      name: "Inverter Air Conditioner (12,000 BTU)",
      watts: 1200,
      daytimeHours: 6,
      nighttimeBackupHours: 4,
      surgeFactor: 1.5,
      surgeCategory: "INVERTER_MOTOR",
      dutyCycle: 0.6,
    },
    {
      id: "water-pump-1hp",
      name: "Borehole / Booster Water Pump (1HP)",
      watts: 750,
      daytimeHours: 3,
      nighttimeBackupHours: 0,
      surgeFactor: 3,
      surgeCategory: "MOTOR",
    },
    {
      id: "commercial-chiller-cold-room",
      name: "Commercial Chiller / Cold Room",
      watts: 1500,
      daytimeHours: 12,
      nighttimeBackupHours: 12,
      surgeFactor: 3,
      surgeCategory: "COMPRESSOR",
      dutyCycle: 0.55,
    },
  ],
  HEATING_KITCHEN: [
    {
      id: "microwave-induction-burner",
      name: "Microwave / Induction Burner",
      watts: 1200,
      daytimeHours: 1,
      nighttimeBackupHours: 0,
      surgeFactor: 1,
      surgeCategory: "RESISTIVE",
    },
    {
      id: "salon-hair-dryer-heat-gun",
      name: "Salon Hair Dryer / Heat Gun",
      watts: 1800,
      daytimeHours: 1,
      nighttimeBackupHours: 0,
      surgeFactor: 1,
      surgeCategory: "RESISTIVE",
    },
    {
      id: "electric-kettle",
      name: "Electric Kettle",
      watts: 2000,
      daytimeHours: 0.5,
      nighttimeBackupHours: 0,
      surgeFactor: 1,
      surgeCategory: "RESISTIVE",
    },
    {
      id: "electric-cooker-plate",
      name: "Electric Cooker Plate",
      watts: 1500,
      daytimeHours: 2,
      nighttimeBackupHours: 0,
      surgeFactor: 1,
      surgeCategory: "RESISTIVE",
    },
  ],
  COMMERCIAL_AGRI: [
    {
      id: "pos-router-cctv",
      name: "POS Terminal, Router & CCTV",
      watts: 90,
      daytimeHours: 10,
      nighttimeBackupHours: 14,
      surgeFactor: 1,
      surgeCategory: "ELECTRONIC",
    },
    {
      id: "drip-irrigation-pump-half-hp",
      name: "Drip Irrigation Pump (0.5HP)",
      watts: 373,
      daytimeHours: 4,
      nighttimeBackupHours: 0,
      surgeFactor: 3,
      surgeCategory: "MOTOR",
    },
    {
      id: "grain-mill-2hp",
      name: "Agricultural Grain Mill (2HP)",
      watts: 1492,
      daytimeHours: 2,
      nighttimeBackupHours: 0,
      surgeFactor: 3,
      surgeCategory: "MOTOR",
    },
  ],
} as const;

export const APPLIANCE_PRESETS = {
  ELECTRONICS_LIGHTING: APPLIANCE_PRESET_BASES.ELECTRONICS_LIGHTING.map(
    withDefaultDutyCycle,
  ),
  COOLING_MOTORS: APPLIANCE_PRESET_BASES.COOLING_MOTORS.map(
    withDefaultDutyCycle,
  ),
  HEATING_KITCHEN: APPLIANCE_PRESET_BASES.HEATING_KITCHEN.map(
    withDefaultDutyCycle,
  ),
  COMMERCIAL_AGRI: APPLIANCE_PRESET_BASES.COMMERCIAL_AGRI.map(
    withDefaultDutyCycle,
  ),
};

export const APPLIANCE_PRESET_GROUPS: {
  id: string;
  label: string;
  appliances: SolarAppliancePreset[];
}[] = [
  {
    id: "ELECTRONICS_LIGHTING",
    label: "Electronics & Lighting",
    appliances: APPLIANCE_PRESETS.ELECTRONICS_LIGHTING,
  },
  {
    id: "COOLING_MOTORS",
    label: "Cooling & Motors",
    appliances: APPLIANCE_PRESETS.COOLING_MOTORS,
  },
  {
    id: "HEATING_KITCHEN",
    label: "Heating & Kitchen",
    appliances: APPLIANCE_PRESETS.HEATING_KITCHEN,
  },
  {
    id: "COMMERCIAL_AGRI",
    label: "Commercial & Agriculture",
    appliances: APPLIANCE_PRESETS.COMMERCIAL_AGRI,
  },
];

export const SOLAR_APPLIANCE_PRESETS = [
  ...APPLIANCE_PRESET_GROUPS.flatMap((group) => group.appliances),
];
export type ElectricalUnit = "WATTS" | "AMPS" | "HP";

export function convertElectricalUnit({
  unit,
  value,
}: {
  unit: ElectricalUnit;
  value: number;
}): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError("Electrical value must be finite and non-negative.");
  }
  switch (unit) {
    case "WATTS":
      return value;
    case "AMPS":
      return value * 230;
    case "HP":
      return value * 746;
  }
}

export type ApplianceLoadInput = {
  id: string;
  name: string;
  watts: number;
  quantity: number;
  daytimeHours: number;
  nighttimeBackupHours: number;
  dutyCycle?: number;
  surgeFactor: number;
  surgeCategory?: ApplianceSurgeCategory;
};

export type SolarApplianceLoad = ApplianceLoadInput;

export type ApplianceAuditInput = {
  mode: "appliance";
  appliances: readonly SolarApplianceLoad[];
  desiredBackupAutonomyHours?: number;
  tariffKesPerKwh?: number;
  peakSunHours?: number;
  systemArchitecture?: SolarSystemArchitecture;
};

export type MonthlyBillInput = {
  mode: "monthlyBill";
  monthlyBillKes: number;
  nighttimeBackupRatio: number;
  desiredBackupAutonomyHours?: number;
  tariffKesPerKwh?: number;
  peakSunHours?: number;
  systemArchitecture?: SolarSystemArchitecture;
};

export type SolarCalculatorInput = ApplianceAuditInput | MonthlyBillInput;

export type SolarSystemRecommendation = {
  continuousLoadWatts: number;
  peakSurgeWatts: number;
  dailyEnergyKwh: number;
  nighttimeBackupKwh: number;
  recommendedInverterKva: number;
  requiredInverterKva: number;
  exceedsStandardInverterRange: boolean;
  recommendedBatteryKwh: number;
  usableBatteryKwh: number;
  batteryModuleCount: number;
  requiredSolarArrayKw: number;
  recommendedSolarArrayKw: number;
  estimatedPanelCount: number;
  requiredMpptChargeCurrentA: number;
  pvStringSizing: string;
  batteryBreakerAmps: number | null;
  roofAreaM2: number;
  systemArchitecture: SolarSystemArchitecture;
  systemVoltageV: 24 | 48;
  inverterUtilizationPercent: number;
  hasHeavyInductiveMotors: boolean;
  peakSunHours: number;
  estimatedMonthlySavingsKes: number;
  estimatedMonthlyEnergyKwh: number;
  advisoryNotices: string[];
};

export type BomCatalogProduct = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  category: string;
  price: number;
  stockCount: number;
  inverterCapacityKva?: number | null;
  systemVoltageV?: number | null;
  supportedSystemVoltagesV?: number[];
  supportedArchitectures?: SolarSystemArchitecture[];
  solarPanelWatts?: number | null;
  batteryNominalVoltageV?: number | null;
  batteryCapacityKwh?: number | null;
  batteryUsableDepthOfDischargePercent?: number | null;
  mountingPanelCapacity?: number | null;
  cableLengthM?: number | null;
  includedPieces?: number | null;
  hasAcSurgeProtection?: boolean;
  hasDcSurgeProtection?: boolean;
  includesDcIsolator?: boolean;
};

export type CalculatedBomLineItem = {
  productId: string;
  name: string;
  slug: string;
  sku: string;
  category: string;
  quantity: number;
  unitPriceKes: number;
  lineTotalKes: number;
  stockCount: number;
  inStock: boolean;
  section: "EQUIPMENT" | "BOS";
  inverterCapacityKva?: number;
  systemVoltageV?: number;
};

export type InverterMatchStatus =
  | "EXACT"
  | "STEPPED_UP"
  | "CUSTOM_QUOTE_REQUIRED";

export type CalculatedBom = {
  items: CalculatedBomLineItem[];
  missingProducts: string[];
  unmatchedItems: string[];
  inverterMatchStatus: InverterMatchStatus;
  inverterMatchExplanation: string;
  matchedInverterKva: number | null;
  requiredSolarArrayKw: number;
  selectedPanelCount: number;
  selectedPanelWatts: number | null;
  selectedArrayWatts: number;
  requiredUsableBatteryKwh: number;
  requiresCustomQuotation: boolean;
  equipmentSubtotalKes: number;
  bosSubtotalKes: number;
  estimatedHardwareTotalKes: number;
  estimatedInstallationRangeKes: {
    minKes: number;
    maxKes: number;
  };
};

function productCapacityKva(product: BomCatalogProduct): number | null {
  if (
    product.inverterCapacityKva !== undefined &&
    product.inverterCapacityKva !== null
  ) {
    return product.inverterCapacityKva;
  }
  const capacityMatch = `${product.name} ${product.sku}`.match(
    /(\d+(?:\.\d+)?)\s*k(?:va|w)\b/i,
  );
  return capacityMatch ? Number(capacityMatch[1]) : null;
}

export function catalogProductSupportsArchitecture(
  product: BomCatalogProduct,
  architecture: SolarSystemArchitecture,
): boolean {
  if (product.supportedArchitectures !== undefined) {
    return product.supportedArchitectures.includes(architecture);
  }

  const productText = `${product.name} ${product.sku}`;
  switch (architecture) {
    case "HYBRID_BACKUP":
      return /hybrid/i.test(productText);
    case "OFF_GRID":
      return /off[\s-]?grid/i.test(productText);
    case "GRID_TIE_SAVINGS":
      return /grid[\s-]?tie|on[\s-]?grid/i.test(productText);
  }
}

function batterySeriesCount(
  product: BomCatalogProduct,
  systemVoltageV: number,
): number | null {
  const batteryVoltageV = product.batteryNominalVoltageV;
  if (
    batteryVoltageV === undefined ||
    batteryVoltageV === null ||
    !Number.isFinite(batteryVoltageV) ||
    batteryVoltageV <= 0
  ) {
    return null;
  }

  if (
    batteryVoltageV >= systemVoltageV &&
    batteryVoltageV <= systemVoltageV * 1.1
  ) {
    return 1;
  }

  const seriesModules = systemVoltageV / batteryVoltageV;
  const roundedSeriesModules = Math.round(seriesModules);
  return roundedSeriesModules >= 1 &&
    Math.abs(seriesModules - roundedSeriesModules) < 0.02
    ? roundedSeriesModules
    : null;
}

function batteryUsableKwhPerModule(product: BomCatalogProduct): number | null {
  const nominalCapacityKwh = product.batteryCapacityKwh;
  if (
    nominalCapacityKwh === undefined ||
    nominalCapacityKwh === null ||
    !Number.isFinite(nominalCapacityKwh) ||
    nominalCapacityKwh <= 0
  ) {
    return null;
  }

  const configuredDepth =
    product.batteryUsableDepthOfDischargePercent;
  const inferredDepth =
    /lifepo.?4|lifepo₄|\blfp\b/i.test(`${product.name} ${product.sku}`)
      ? LIFEPO4_USABLE_DEPTH_OF_DISCHARGE * 100
      : LEAD_ACID_USABLE_DEPTH_OF_DISCHARGE * 100;
  const depthPercent =
    configuredDepth !== undefined &&
    configuredDepth !== null &&
    Number.isFinite(configuredDepth) &&
    configuredDepth > 0 &&
    configuredDepth <= 100
      ? configuredDepth
      : inferredDepth;

  return nominalCapacityKwh * (depthPercent / 100);
}

export function buildCalculatedBom(
  recommendation: SolarSystemRecommendation,
  catalogProducts: readonly BomCatalogProduct[],
): CalculatedBom {
  const items: CalculatedBomLineItem[] = [];
  const missingProducts: string[] = [];
  const unmatchedItems: string[] = [];
  const addLine = (
    product: BomCatalogProduct | undefined,
    requirement: string,
    quantity: number,
    section: CalculatedBomLineItem["section"],
    inverterDetails?: {
      inverterCapacityKva: number;
      systemVoltageV: number;
    },
  ): boolean => {
    if (quantity <= 0) {
      return true;
    }
    if (!product) {
      missingProducts.push(requirement);
      return false;
    }
    const unitPriceKes = Number(product.price);
    items.push({
      productId: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      category: product.category,
      quantity,
      unitPriceKes,
      lineTotalKes: Number((unitPriceKes * quantity).toFixed(2)),
      stockCount: product.stockCount,
      inStock: product.stockCount >= quantity,
      section,
      ...inverterDetails,
    });
    return true;
  };
  const findByCategoryAndText = (
    categoryNeedle: string,
    textPattern: RegExp,
    isVerified: (product: BomCatalogProduct) => boolean = () => true,
    requiredQuantity: (product: BomCatalogProduct) => number = () => 1,
  ) => {
    const matches = catalogProducts.filter(
      (product) =>
        product.category.toLowerCase().includes(categoryNeedle) &&
        textPattern.test(
          `${product.name} ${product.slug} ${product.sku}`.toLowerCase(),
        ) &&
        isVerified(product),
    );
    const fullyStocked = matches.filter(
      (product) => product.stockCount >= requiredQuantity(product),
    );
    const stocked = matches.filter((product) => product.stockCount > 0);
    return fullyStocked[0] ?? stocked[0] ?? matches[0];
  };

  const requiredSolarArrayKw = recommendation.requiredSolarArrayKw;
  const requiredArrayWatts = requiredSolarArrayKw * 1000;
  const panelCandidates = catalogProducts
    .filter((product) => product.category.toLowerCase().includes("solar panel"))
    .flatMap((product) => {
      const panelWatts = product.solarPanelWatts;
      return panelWatts !== undefined &&
        panelWatts !== null &&
        Number.isFinite(panelWatts) &&
        panelWatts > 0
        ? [
            {
              product,
              panelWatts,
              panelCount:
                requiredArrayWatts > 0
                  ? Math.ceil(requiredArrayWatts / panelWatts)
                  : 0,
            },
          ]
        : [];
    });
  const stockedPanelCandidates = panelCandidates.filter(
    (candidate) => candidate.product.stockCount > 0,
  );
  const selectedPanel = [
    ...(panelCandidates.some(
      (candidate) =>
        candidate.product.stockCount >= candidate.panelCount &&
        candidate.panelCount > 0,
    )
      ? panelCandidates.filter(
          (candidate) =>
            candidate.product.stockCount >= candidate.panelCount &&
            candidate.panelCount > 0,
        )
      : stockedPanelCandidates.length > 0
        ? stockedPanelCandidates
        : panelCandidates),
  ].sort(
    (left, right) =>
      left.panelCount * left.panelWatts -
        requiredArrayWatts -
        (right.panelCount * right.panelWatts - requiredArrayWatts) ||
      left.product.price - right.product.price,
  )[0];
  const selectedPanelCount = selectedPanel?.panelCount ?? 0;
  const selectedPanelWatts = selectedPanel?.panelWatts ?? null;
  const selectedArrayWatts =
    selectedPanelCount * (selectedPanelWatts ?? 0);
  const panelsMatched = addLine(
    selectedPanel?.product,
    "Active solar panel SKU with a rated wattage",
    requiredArrayWatts > 0 ? selectedPanelCount || 1 : 0,
    "EQUIPMENT",
  );
  if (!panelsMatched && requiredArrayWatts > 0) {
    unmatchedItems.push(
      `No active catalog solar panel has a verified wattage to meet the ${requiredArrayWatts.toFixed(0)} W array requirement.`,
    );
  }

  const inverterRequiredKva = Math.max(
    recommendation.requiredInverterKva,
    recommendation.recommendedInverterKva,
  );
  const compatibleInverters = catalogProducts
    .filter((product) => product.category.toLowerCase().includes("inverter"))
    .map((product) => ({ product, capacityKva: productCapacityKva(product) }))
    .filter(
      (candidate) =>
        candidate.capacityKva !== null &&
        candidate.capacityKva >= inverterRequiredKva &&
        catalogProductSupportsArchitecture(
          candidate.product,
          recommendation.systemArchitecture,
        ) &&
        (candidate.product.systemVoltageV ===
          recommendation.systemVoltageV ||
          candidate.product.supportedSystemVoltagesV?.includes(
            recommendation.systemVoltageV,
          )),
    );
  const stockedCompatibleInverters = compatibleInverters
    .filter((candidate) => candidate.product.stockCount > 0)
    .sort(
      (left, right) =>
      (left.capacityKva ?? Number.POSITIVE_INFINITY) -
        (right.capacityKva ?? Number.POSITIVE_INFINITY) ||
        left.product.price - right.product.price,
    );
  const allSizedCompatibleInverters = [...compatibleInverters].sort(
    (left, right) =>
    (left.capacityKva ?? Number.POSITIVE_INFINITY) -
      (right.capacityKva ?? Number.POSITIVE_INFINITY) ||
    left.product.price - right.product.price,
  );
  const selectedInverter =
    stockedCompatibleInverters[0] ?? allSizedCompatibleInverters[0];
  const exactInverter =
    selectedInverter &&
    Math.abs((selectedInverter.capacityKva ?? 0) - inverterRequiredKva) < 0.01
    ? selectedInverter
    : undefined;
  let inverterMatchStatus: InverterMatchStatus = exactInverter
    ? "EXACT"
    : selectedInverter
      ? "STEPPED_UP"
      : "CUSTOM_QUOTE_REQUIRED";
  const matchedInverterKva = selectedInverter?.capacityKva ?? null;
  const inverterMatchExplanation = exactInverter
    ? `Matched ${matchedInverterKva} kVA, ${recommendation.systemVoltageV} V SKU ${exactInverter.product.sku} for ${recommendation.systemArchitecture}.`
    : selectedInverter
      ? `Stepped up to ${selectedInverter.product.name} (${matchedInverterKva} kVA; SKU ${selectedInverter.product.sku}) for ${recommendation.systemArchitecture}; the calculated minimum is ${inverterRequiredKva} kVA.${selectedInverter.product.stockCount < 1 ? " This SKU is currently out of stock." : ""}`
      : `No active ${recommendation.systemArchitecture} inverter on a ${recommendation.systemVoltageV} V bus can meet the ${inverterRequiredKva} kVA continuous/surge requirement; custom or parallel engineering is required.`;
  const inverterMatched = addLine(
    selectedInverter?.product,
    `Active ${recommendation.systemArchitecture} inverter for a ${recommendation.systemVoltageV} V bus rated ${inverterRequiredKva} kVA or higher`,
    inverterRequiredKva > 0 ? 1 : 0,
    "EQUIPMENT",
    selectedInverter?.capacityKva === null ||
      selectedInverter?.capacityKva === undefined
      ? undefined
      : {
          inverterCapacityKva: selectedInverter.capacityKva,
          systemVoltageV: recommendation.systemVoltageV,
        },
  );
  if (!inverterMatched) {
    unmatchedItems.push(
      `${inverterRequiredKva} kVA ${recommendation.systemVoltageV} V ${recommendation.systemArchitecture} inverter (Custom Engineering)`,
    );
  }

  const requiredUsableBatteryKwh = recommendation.nighttimeBackupKwh;
  let batteryMatched = true;
  if (
    recommendation.systemArchitecture !== "GRID_TIE_SAVINGS" &&
    requiredUsableBatteryKwh > 0
  ) {
    const batteryCandidates = catalogProducts
      .filter((product) => product.category.toLowerCase().includes("batter"))
      .flatMap((product) => {
        const seriesCount = batterySeriesCount(
          product,
          recommendation.systemVoltageV,
        );
        const usableKwhPerModule = batteryUsableKwhPerModule(product);
        if (seriesCount === null || usableKwhPerModule === null) {
          return [];
        }
        const strings = Math.ceil(
          requiredUsableBatteryKwh /
            (usableKwhPerModule * seriesCount),
        );
        const quantity = strings * seriesCount;
        return [
          {
            product,
            quantity,
            usableKwh:
              usableKwhPerModule * quantity,
          },
        ];
      });
    const stockedBatteryCandidates = batteryCandidates.filter(
      (candidate) => candidate.product.stockCount > 0,
    );
    const fullyStockedBatteryCandidates = batteryCandidates.filter(
      (candidate) => candidate.product.stockCount >= candidate.quantity,
    );
    const selectedBattery = [
      ...(fullyStockedBatteryCandidates.length > 0
        ? fullyStockedBatteryCandidates
        : stockedBatteryCandidates.length > 0
          ? stockedBatteryCandidates
          : batteryCandidates),
    ].sort(
      (left, right) =>
        left.usableKwh -
          requiredUsableBatteryKwh -
          (right.usableKwh - requiredUsableBatteryKwh) ||
        left.product.price * left.quantity -
          right.product.price * right.quantity,
    )[0];
    batteryMatched = addLine(
      selectedBattery?.product,
      `Active battery SKU compatible with the ${recommendation.systemVoltageV} V bus and ${requiredUsableBatteryKwh.toFixed(2)} kWh usable requirement`,
      selectedBattery?.quantity ?? Math.max(1, recommendation.batteryModuleCount),
      "EQUIPMENT",
    );
    if (!batteryMatched) {
      unmatchedItems.push(
        `No active battery SKU has verified capacity and voltage compatibility for a ${recommendation.systemVoltageV} V bus with ${requiredUsableBatteryKwh.toFixed(2)} kWh usable storage.`,
      );
    }
  }

  const panelCountForBos =
    selectedPanelCount || recommendation.estimatedPanelCount;
  const findBestBosProduct = (
    categoryNeedle: string,
    textPattern: RegExp,
    isVerified: (product: BomCatalogProduct) => boolean,
    score: (product: BomCatalogProduct) => number,
    requiredQuantity: (product: BomCatalogProduct) => number,
  ) => {
    const matches = catalogProducts.filter(
      (product) =>
        product.category.toLowerCase().includes(categoryNeedle) &&
        textPattern.test(
          `${product.name} ${product.slug} ${product.sku}`.toLowerCase(),
        ) &&
        isVerified(product),
    );
    const fullyStockedMatches = matches.filter(
      (product) => product.stockCount >= requiredQuantity(product),
    );
    const stockedMatches = matches.filter((product) => product.stockCount > 0);
    const preferredMatches =
      fullyStockedMatches.length > 0
        ? fullyStockedMatches
        : stockedMatches.length > 0
          ? stockedMatches
          : matches;
    return [...preferredMatches].sort(
      (left, right) => score(left) - score(right) || left.price - right.price,
    )[0];
  };
  const mountingProduct = findBestBosProduct(
    "mount",
    /rail|mount/,
    (product) =>
      product.mountingPanelCapacity !== undefined &&
      product.mountingPanelCapacity !== null &&
      product.mountingPanelCapacity > 0,
    (product) => {
      const capacity = product.mountingPanelCapacity;
      return capacity && capacity > 0
        ? Math.ceil(panelCountForBos / capacity) * capacity -
            panelCountForBos
        : Number.POSITIVE_INFINITY;
    },
    (product) =>
      Math.ceil(
        panelCountForBos /
          Math.max(1, product.mountingPanelCapacity ?? 1),
      ),
  );
  const mountingPanelCapacity = mountingProduct?.mountingPanelCapacity;
  const mountingQuantity =
    panelCountForBos > 0 &&
    mountingPanelCapacity !== undefined &&
    mountingPanelCapacity !== null &&
    mountingPanelCapacity > 0
      ? Math.ceil(panelCountForBos / mountingPanelCapacity)
      : panelCountForBos > 0
        ? 1
        : 0;
  const cableProduct = findBestBosProduct(
    "cable",
    /6\s?mm|6mm/,
    (product) =>
      product.cableLengthM !== undefined &&
      product.cableLengthM !== null &&
      product.cableLengthM > 0,
    (product) =>
      Math.ceil(
        (panelCountForBos * SOLAR_CABLE_ALLOWANCE_METERS_PER_PANEL) /
          (product.cableLengthM ?? 1),
      ) *
        (product.cableLengthM ?? 1) -
      panelCountForBos * SOLAR_CABLE_ALLOWANCE_METERS_PER_PANEL,
    (product) =>
      Math.ceil(
        (panelCountForBos * SOLAR_CABLE_ALLOWANCE_METERS_PER_PANEL) /
          Math.max(1, product.cableLengthM ?? 1),
      ),
  );
  const cableQuantity =
    panelCountForBos > 0 && cableProduct?.cableLengthM
      ? Math.ceil(
          (panelCountForBos * SOLAR_CABLE_ALLOWANCE_METERS_PER_PANEL) /
            cableProduct.cableLengthM,
        )
      : panelCountForBos > 0
        ? 1
        : 0;
  const connectorProduct = findByCategoryAndText(
    "accessor",
    /mc4/,
    (product) =>
      product.includedPieces !== undefined &&
      product.includedPieces !== null &&
      product.includedPieces > 0,
    (product) =>
      Math.ceil(
        (panelCountForBos * 2) / Math.max(1, product.includedPieces ?? 1),
      ),
  );
  const connectorPairs =
    panelCountForBos > 0 && connectorProduct?.includedPieces
      ? Math.ceil((panelCountForBos * 2) / connectorProduct.includedPieces)
      : panelCountForBos > 0
        ? panelCountForBos
        : 0;
  const protectionMatches = catalogProducts.filter(
    (product) =>
      product.category.toLowerCase().includes("protect") &&
      /combiner|ac.?dc|spd/i.test(
        `${product.name} ${product.slug} ${product.sku}`,
      ) &&
      product.hasAcSurgeProtection === true &&
      product.hasDcSurgeProtection === true,
  );
  const protectionProduct =
    protectionMatches.find((product) => product.stockCount > 0) ??
    protectionMatches[0];
  const bosItems: {
    product: BomCatalogProduct | undefined;
    requirement: string;
    quantity: number;
  }[] = [
    {
      product: mountingProduct,
      requirement: "Active mounting rail set with a verified panel capacity",
      quantity: mountingQuantity,
    },
    {
      product: cableProduct,
      requirement: "Active 6 mm² solar cable SKU",
      quantity: cableQuantity,
    },
    {
      product: connectorProduct,
      requirement: "Active MC4 connector pack with a verified piece count",
      quantity: connectorPairs,
    },
    {
      product: protectionProduct,
      requirement: "Active AC/DC combiner and surge protection SKU",
      quantity: panelCountForBos > 0 ? 1 : 0,
    },
  ];

  for (const item of bosItems) {
    const matched = addLine(
      item.product,
      item.requirement,
      item.quantity,
      "BOS",
    );
    if (!matched && item.quantity > 0) {
      unmatchedItems.push(
        `${item.quantity} × ${item.requirement} is not available in the active catalog.`,
      );
    }
  }

  for (const item of items) {
    if (!item.inStock) {
      unmatchedItems.push(
        `${item.name} (${item.sku}) requires ${item.quantity}; only ${item.stockCount} are in stock.`,
      );
    }
  }

  const requiresCustomQuotation =
    !inverterMatched ||
    !panelsMatched ||
    !batteryMatched ||
    missingProducts.length > 0;
  if (requiresCustomQuotation) {
    inverterMatchStatus = "CUSTOM_QUOTE_REQUIRED";
  }
  const finalInverterMatchExplanation =
    requiresCustomQuotation && inverterMatched
      ? `${inverterMatchExplanation} One or more required BOM items are missing from the active catalog.`
      : inverterMatchExplanation;

  const equipmentSubtotalKes = items
    .filter((item) => item.section === "EQUIPMENT")
    .reduce((total, item) => total + item.lineTotalKes, 0);
  const bosSubtotalKes = items
    .filter((item) => item.section === "BOS")
    .reduce((total, item) => total + item.lineTotalKes, 0);
  const estimatedHardwareTotalKes = equipmentSubtotalKes + bosSubtotalKes;

  return {
    items,
    missingProducts,
    unmatchedItems,
    inverterMatchStatus,
    inverterMatchExplanation: finalInverterMatchExplanation,
    matchedInverterKva,
    requiredSolarArrayKw,
    selectedPanelCount,
    selectedPanelWatts,
    selectedArrayWatts,
    requiredUsableBatteryKwh,
    requiresCustomQuotation,
    equipmentSubtotalKes,
    bosSubtotalKes,
    estimatedHardwareTotalKes,
    estimatedInstallationRangeKes: {
      minKes: Number((estimatedHardwareTotalKes * 0.12).toFixed(2)),
      maxKes: Number((estimatedHardwareTotalKes * 0.18).toFixed(2)),
    },
  };
}

const STANDARD_INVERTER_SIZES_KVA = [1.5, 3, 5, 8, 10, 15, 20] as const;
const BILL_MODE_ACTIVE_LOAD_HOURS = 8;
const BILL_MODE_SURGE_FACTOR = 1.5;
const DAYS_PER_MONTH = 30;

function assertFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite, non-negative number.`);
  }
}

function assertHours(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 24) {
    throw new RangeError(`${label} must be between 0 and 24 hours.`);
  }
}

function getTariff(tariff: number | undefined): number {
  const resolvedTariff = tariff ?? DEFAULT_TARIFF_KES_PER_KWH;
  if (!Number.isFinite(resolvedTariff) || resolvedTariff <= 0) {
    throw new RangeError("Tariff must be a finite, positive KES/kWh value.");
  }
  return resolvedTariff;
}

function roundInverterSize(requiredKva: number): {
  recommendedKva: number;
  exceedsStandardRange: boolean;
} {
  const availableSize = STANDARD_INVERTER_SIZES_KVA.find(
    (size) => size >= requiredKva,
  );
  return {
    recommendedKva:
      availableSize ??
      STANDARD_INVERTER_SIZES_KVA[STANDARD_INVERTER_SIZES_KVA.length - 1],
    exceedsStandardRange: availableSize === undefined,
  };
}

export function calculateSolarSystem(
  input: SolarCalculatorInput,
): SolarSystemRecommendation {
  const autonomyHours =
    input.desiredBackupAutonomyHours ?? DEFAULT_BACKUP_AUTONOMY_HOURS;
  assertFiniteNonNegative(autonomyHours, "Backup autonomy");
  const tariffKesPerKwh = getTariff(input.tariffKesPerKwh);
  const systemArchitecture = input.systemArchitecture ?? "HYBRID_BACKUP";
  const peakSunHours = input.peakSunHours ?? KENYA_PEAK_SUN_HOURS;
  if (!Number.isFinite(peakSunHours) || peakSunHours <= 0) {
    throw new RangeError("Peak sun hours must be a finite, positive number.");
  }

  let continuousLoadWatts = 0;
  let peakSurgeWatts = 0;
  let dailyEnergyKwh = 0;
  let daytimeEnergyKwh = 0;
  let daytimeLoadWatts = 0;
  let daytimePeakSurgeWatts = 0;
  let nighttimeBackupKwh = 0;
  let monthlyBillKes = 0;
  let hasHeavyInductiveMotors = false;
  const advisoryNotices: string[] = [];

  if (input.mode === "appliance") {
    for (const appliance of input.appliances) {
      assertFiniteNonNegative(appliance.watts, `${appliance.name} watts`);
      assertFiniteNonNegative(appliance.quantity, `${appliance.name} quantity`);
      assertFiniteNonNegative(
        appliance.nighttimeBackupHours,
        `${appliance.name} nighttime hours`,
      );
      assertFiniteNonNegative(
        appliance.daytimeHours,
        `${appliance.name} daytime hours`,
      );
      assertHours(appliance.daytimeHours, `${appliance.name} daytime hours`);
      assertHours(
        appliance.nighttimeBackupHours,
        `${appliance.name} nighttime hours`,
      );
      if (appliance.daytimeHours + appliance.nighttimeBackupHours > 24) {
        throw new RangeError(
          `${appliance.name} daytime and nighttime hours cannot exceed 24.`,
        );
      }
      if (!Number.isInteger(appliance.quantity)) {
        throw new RangeError(`${appliance.name} quantity must be a whole number.`);
      }
      if (!Number.isFinite(appliance.surgeFactor) || appliance.surgeFactor < 1) {
        throw new RangeError(`${appliance.name} surge factor must be at least 1.`);
      }
      const dutyCycle = appliance.dutyCycle ?? 1;
      if (!Number.isFinite(dutyCycle) || dutyCycle < 0 || dutyCycle > 1) {
        throw new RangeError(
          `${appliance.name} duty cycle must be between 0 and 1.`,
        );
      }

      const runningWatts = appliance.watts * appliance.quantity;
      continuousLoadWatts += runningWatts;
      peakSurgeWatts += runningWatts * appliance.surgeFactor;
      if (appliance.daytimeHours > 0) {
        daytimeLoadWatts += runningWatts;
        daytimePeakSurgeWatts += runningWatts * appliance.surgeFactor;
      }
      const applianceDaytimeEnergyKwh =
        (runningWatts * appliance.daytimeHours * dutyCycle) / 1000;
      daytimeEnergyKwh += applianceDaytimeEnergyKwh;
      dailyEnergyKwh +=
        (runningWatts *
          (appliance.daytimeHours + appliance.nighttimeBackupHours) *
          dutyCycle) /
        1000;
      nighttimeBackupKwh +=
        (runningWatts * appliance.nighttimeBackupHours * dutyCycle) / 1000;
    }
    hasHeavyInductiveMotors = input.appliances.some(
      (appliance) =>
        appliance.quantity > 0 &&
        (appliance.surgeCategory === "MOTOR" ||
          appliance.surgeCategory === "COMPRESSOR") &&
        appliance.watts * appliance.quantity >= 1000 &&
        appliance.surgeFactor >= 2.5 &&
        (systemArchitecture !== "GRID_TIE_SAVINGS" ||
          appliance.daytimeHours > 0),
    );
    if (hasHeavyInductiveMotors) {
      advisoryNotices.push(
        "Heavy inductive motor loads are included. Consider a soft-start device or a dedicated VFD pump inverter and confirm starting-current compatibility with an engineer.",
      );
    }

    if (systemArchitecture === "GRID_TIE_SAVINGS") {
      dailyEnergyKwh = daytimeEnergyKwh;
      nighttimeBackupKwh = 0;
      continuousLoadWatts = daytimeLoadWatts;
      peakSurgeWatts = daytimePeakSurgeWatts;
    } else {
      nighttimeBackupKwh *= autonomyHours / DEFAULT_NIGHT_WINDOW_HOURS;
      if (systemArchitecture === "OFF_GRID") {
        nighttimeBackupKwh *= BOS_SIZING_MARGIN;
      }
    }
    monthlyBillKes = dailyEnergyKwh * DAYS_PER_MONTH * tariffKesPerKwh;
  } else {
    assertFiniteNonNegative(input.monthlyBillKes, "Monthly KPLC bill");
    if (
      !Number.isFinite(input.nighttimeBackupRatio) ||
      input.nighttimeBackupRatio < 0 ||
      input.nighttimeBackupRatio > 1
    ) {
      throw new RangeError("Nighttime backup ratio must be between 0 and 1.");
    }

    monthlyBillKes = input.monthlyBillKes;
    dailyEnergyKwh =
      monthlyBillKes / tariffKesPerKwh / DAYS_PER_MONTH;
    if (systemArchitecture === "GRID_TIE_SAVINGS") {
      dailyEnergyKwh *= 1 - input.nighttimeBackupRatio;
      daytimeEnergyKwh = dailyEnergyKwh;
      nighttimeBackupKwh = 0;
      continuousLoadWatts = dailyEnergyKwh * 1000 / BILL_MODE_ACTIVE_LOAD_HOURS;
      peakSurgeWatts = continuousLoadWatts * BILL_MODE_SURGE_FACTOR;
    } else {
      daytimeEnergyKwh =
        dailyEnergyKwh * (1 - input.nighttimeBackupRatio);
      nighttimeBackupKwh =
        dailyEnergyKwh *
        input.nighttimeBackupRatio *
        (autonomyHours / DEFAULT_NIGHT_WINDOW_HOURS);
      if (systemArchitecture === "OFF_GRID") {
        nighttimeBackupKwh *= BOS_SIZING_MARGIN;
      }
      continuousLoadWatts =
        (dailyEnergyKwh * 1000) / BILL_MODE_ACTIVE_LOAD_HOURS;
      peakSurgeWatts = continuousLoadWatts * BILL_MODE_SURGE_FACTOR;
    }
  }

  const requiredInverterKva =
    Math.max(continuousLoadWatts * 1.25, peakSurgeWatts) /
    (1000 * INVERTER_POWER_FACTOR);
  const inverter = roundInverterSize(requiredInverterKva);
  const batteryModuleCount =
    systemArchitecture !== "GRID_TIE_SAVINGS" && nighttimeBackupKwh > 0
      ? Math.ceil(
          nighttimeBackupKwh /
            LIFEPO4_USABLE_DEPTH_OF_DISCHARGE /
            BATTERY_MODULE_CAPACITY_KWH,
        )
      : 0;
  const minimumInverterKva =
    batteryModuleCount >= 2 ||
    peakSurgeWatts >= 1800 ||
    hasHeavyInductiveMotors
      ? 5
      : batteryModuleCount >= 1 || peakSurgeWatts >= 750
        ? 3
        : 0;
  const recommendedInverterKva = Math.max(
    inverter.recommendedKva,
    minimumInverterKva,
  );
  const systemVoltageV: 24 | 48 =
    batteryModuleCount >= 1 || recommendedInverterKva >= 3 ? 48 : 24;
  const inverterUtilizationPercent =
    recommendedInverterKva > 0
      ? (continuousLoadWatts / (recommendedInverterKva * 800)) * 100
      : 0;
  if (requiredInverterKva > 10) {
    advisoryNotices.push(
      "Recommended inverter capacity exceeds 10 kVA. Request an engineering review for a 3-phase supply or parallel hybrid inverter configuration.",
    );
  }
  const recommendedBatteryKwh =
    batteryModuleCount * BATTERY_MODULE_CAPACITY_KWH;
  const batteryNominalKwh = recommendedBatteryKwh;
  const usableBatteryKwh =
    recommendedBatteryKwh * LIFEPO4_USABLE_DEPTH_OF_DISCHARGE;
  const requiredPvKwFromLoad =
    (dailyEnergyKwh * PV_RECHARGE_WEATHER_MARGIN) /
    (peakSunHours * PV_SYSTEM_EFFICIENCY);
  const requiredPvKwFromBattery =
    (batteryNominalKwh * PV_BATTERY_RECHARGE_FACTOR +
      daytimeEnergyKwh) /
    (peakSunHours * PV_SYSTEM_EFFICIENCY);
  const requiredSolarArrayKw = Math.max(
    requiredPvKwFromLoad,
    requiredPvKwFromBattery,
  );
  const estimatedPanelCount =
    requiredSolarArrayKw > 0
      ? Math.ceil(
          (requiredSolarArrayKw * 1000) / SOLAR_PANEL_CAPACITY_WATTS,
        )
      : 0;
  const recommendedSolarArrayKw = Number(
    (estimatedPanelCount * (SOLAR_PANEL_CAPACITY_WATTS / 1000)).toFixed(2),
  );
  const panelArrayWatts = estimatedPanelCount * SOLAR_PANEL_CAPACITY_WATTS;
  const requiredMpptChargeCurrentA =
    panelArrayWatts > 0
      ? Math.ceil(
          (panelArrayWatts / systemVoltageV) * BOS_SIZING_MARGIN,
        )
      : 0;
  const batteryBreakerAmps =
    batteryModuleCount > 0
      ? Math.ceil(
          (recommendedInverterKva * 1000 * BOS_SIZING_MARGIN) /
            (systemVoltageV * 0.9),
        )
      : null;
  const roofAreaM2 = Number(
    (estimatedPanelCount * SOLAR_PANEL_ROOF_AREA_M2).toFixed(1),
  );
  const pvStringSizing =
    estimatedPanelCount > 0
      ? `${estimatedPanelCount} × ${SOLAR_PANEL_CAPACITY_WATTS} W panels (${panelArrayWatts.toLocaleString()} W total); verify series/parallel strings against inverter MPPT limits`
      : "No PV panels required for the current modeled load.";
  const estimatedMonthlyEnergyKwh = dailyEnergyKwh * DAYS_PER_MONTH;

  return {
    continuousLoadWatts,
    peakSurgeWatts,
    dailyEnergyKwh,
    nighttimeBackupKwh,
    recommendedInverterKva,
    requiredInverterKva,
    exceedsStandardInverterRange: inverter.exceedsStandardRange,
    recommendedBatteryKwh,
    usableBatteryKwh,
    batteryModuleCount,
    requiredSolarArrayKw,
    recommendedSolarArrayKw,
    estimatedPanelCount,
    requiredMpptChargeCurrentA,
    pvStringSizing,
    batteryBreakerAmps,
    roofAreaM2,
    systemArchitecture,
    systemVoltageV,
    inverterUtilizationPercent,
    hasHeavyInductiveMotors,
    peakSunHours,
    estimatedMonthlySavingsKes: Math.min(
      monthlyBillKes,
      estimatedMonthlyEnergyKwh * tariffKesPerKwh,
    ),
    estimatedMonthlyEnergyKwh,
    advisoryNotices,
  };
}
