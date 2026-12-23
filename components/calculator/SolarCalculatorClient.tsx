"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  BatteryCharging,
  CircleDollarSign,
  Plus,
  Printer,
  ShoppingCart,
  Sun,
  Trash2,
  TriangleAlert,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import { useToast } from "@/components/ui/ToastProvider";
import { useCart } from "@/components/cart/CartProvider";
import { formatKes } from "@/lib/format";
import { epraLicenseDetails } from "@/lib/commercial-identity";
import { cn } from "@/lib/utils";
import type { SiteSettingsData } from "@/lib/site-settings";
import {
  BATTERY_MODULE_CAPACITY_KWH,
  APPLIANCE_PRESET_GROUPS,
  buildCalculatedBom,
  calculateSolarSystem,
  convertElectricalUnit,
  DEFAULT_BACKUP_AUTONOMY_HOURS,
  DEFAULT_TARIFF_KES_PER_KWH,
  SOLAR_RESOURCE_PROFILES,
  SURGE_CATEGORY_FACTORS,
  SOLAR_APPLIANCE_PRESETS,
  SOLAR_PANEL_CAPACITY_WATTS,
  SOLAR_PANEL_ROOF_AREA_M2,
  SYSTEM_ARCHITECTURES,
  type ApplianceSurgeCategory,
  type BomCatalogProduct,
  type CalculatedBom,
  type ElectricalUnit,
  type SolarResourceProfileId,
  type SolarApplianceLoad,
  type SolarSystemArchitecture,
  type SolarSystemRecommendation,
} from "@/lib/solar-calculator";

export type CalculatorProduct = BomCatalogProduct;

export type CalculatorKit = {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  inverterCapacityKva: number | null;
  photovoltaicKw: number;
  usableBatteryKwh: number;
  supportedArchitectures: SolarSystemArchitecture[];
  components: {
    productId: string;
    quantity: number;
    name: string;
    slug: string;
    active: boolean;
    stockCount: number;
    unitPriceKes: number;
  }[];
};

type Props = {
  kits: CalculatorKit[];
  products: CalculatorProduct[];
  siteSettings: SiteSettingsData;
};

type ApplianceNumberField =
  | "watts"
  | "quantity"
  | "daytimeHours"
  | "nighttimeBackupHours"
  | "surgeFactor";

const SURGE_CATEGORY_LABELS: Record<ApplianceSurgeCategory, string> = {
  ELECTRONIC: "Electronics · 1×",
  RESISTIVE: "Resistive heating · 1×",
  INVERTER_MOTOR: "Inverter motor · 1.5×",
  COMPRESSOR: "Compressor · 2.5×",
  MOTOR: "Inductive motor · 3×",
};

const INITIAL_PRESET_IDS = new Set([
  "led-lighting-circuit",
  "wifi-router-ont",
  "smart-tv",
  "refrigerator-fridge-freezer",
  "laptop-workstation",
  "security-floodlights",
]);

function createPresetLoad(
  preset: (typeof SOLAR_APPLIANCE_PRESETS)[number],
): SolarApplianceLoad {
  return { ...preset, quantity: 1 };
}

function formatKva(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)} kVA`;
}

function formatDifference(value: number, decimals: number): string {
  const rounded = Number(value.toFixed(decimals));
  return `${rounded >= 0 ? "+" : ""}${rounded.toFixed(decimals)}`;
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  onChange,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "grid min-w-0 gap-1.5 text-xs font-medium text-slate-600",
        className,
      )}
    >
      <span>{label}</span>
      <Input
        aria-label={label}
        className="h-10 w-full min-w-0 bg-white text-sm font-medium"
        max={max}
        min={min}
        onChange={(event) => {
          const valueFromInput = event.currentTarget.valueAsNumber;
          const safeValue = Number.isFinite(valueFromInput)
            ? Math.min(max, Math.max(min, valueFromInput))
            : min;
          onChange(safeValue);
        }}
        step={step}
        type="number"
        value={value}
      />
    </label>
  );
}

function ApplianceEditorFields({
  appliance,
  onNumberChange,
  onSurgeCategoryChange,
}: {
  appliance: SolarApplianceLoad;
  onNumberChange: (field: ApplianceNumberField, value: number) => void;
  onSurgeCategoryChange: (category: ApplianceSurgeCategory) => void;
}) {
  return (
    <div className="mt-4 space-y-3 border-t border-brand-border pt-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <NumberField
          label="Watts (W)"
          max={100000}
          min={0}
          onChange={(value) => onNumberChange("watts", value)}
          step={1}
          value={appliance.watts}
        />
        <NumberField
          label="Quantity"
          max={100}
          min={1}
          onChange={(value) => onNumberChange("quantity", value)}
          step={1}
          value={appliance.quantity}
        />
        <NumberField
          label="Day Hours"
          max={24}
          min={0}
          onChange={(value) => onNumberChange("daytimeHours", value)}
          step={0.5}
          value={appliance.daytimeHours}
        />
        <NumberField
          label="Night Hours"
          max={24}
          min={0}
          onChange={(value) => onNumberChange("nighttimeBackupHours", value)}
          step={0.5}
          value={appliance.nighttimeBackupHours}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600 sm:col-span-2">
          <span>Load Type / Surge Category</span>
          <select
            aria-label="Load type / surge category"
            className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            onChange={(event) =>
              onSurgeCategoryChange(
                event.currentTarget.value as ApplianceSurgeCategory,
              )
            }
            value={appliance.surgeCategory ?? "ELECTRONIC"}
          >
            {Object.entries(SURGE_CATEGORY_LABELS).map(([category, label]) => (
              <option key={category} value={category}>{label}</option>
            ))}
          </select>
        </label>
        <NumberField
          className="sm:col-span-1"
          label="Surge Factor (×)"
          max={10}
          min={1}
          onChange={(value) => onNumberChange("surgeFactor", value)}
          step={0.1}
          value={appliance.surgeFactor}
        />
      </div>
    </div>
  );
}

function SummaryMetric({
  icon: Icon,
  label,
  value,
  detail,
  accent = "amber",
  badge,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
  accent?: "amber" | "brand" | "slate";
  badge?: string;
}) {
  const iconClass =
    accent === "brand"
      ? "bg-brand-soft text-brand-ink"
      : accent === "slate"
        ? "bg-slate-100 text-slate-700"
        : "bg-amber-50 text-amber-700";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            iconClass,
          )}
        >
          <Icon aria-hidden="true" className="size-4.5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1 text-lg font-bold leading-6 text-slate-950">{value}</p>
          {badge ? (
            <Badge
              className="mt-2 whitespace-normal border-amber-300 bg-amber-50 text-amber-900"
              variant="outline"
            >
              {badge}
            </Badge>
          ) : null}
          <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
        </div>
      </div>
    </div>
  );
}

function closestKit(
  kits: CalculatorKit[],
  requirements: {
    inverterKva: number;
    photovoltaicKw: number;
    usableBatteryKwh: number;
  },
  architecture: SolarSystemArchitecture,
): CalculatorKit | null {
  const candidates = kits.flatMap((kit) =>
    kit.inverterCapacityKva !== null &&
    kit.inverterCapacityKva >= requirements.inverterKva &&
    kit.photovoltaicKw >= requirements.photovoltaicKw &&
    (requirements.usableBatteryKwh === 0
      ? kit.usableBatteryKwh === 0
      : kit.usableBatteryKwh >= requirements.usableBatteryKwh) &&
    kit.supportedArchitectures.includes(architecture) &&
    kit.components.every((component) => component.active)
      ? [{ kit }]
      : [],
  );
  const relativeDifference = (
    actual: number,
    target: number,
    minimumScale: number,
  ) => Math.abs(actual - target) / Math.max(target, minimumScale);

  return (
    [...candidates].sort((left, right) => {
      const score = (kit: CalculatorKit) =>
        relativeDifference(
          kit.inverterCapacityKva ?? 0,
          requirements.inverterKva,
          1.5,
        ) +
        relativeDifference(
          kit.photovoltaicKw,
          requirements.photovoltaicKw,
          SOLAR_PANEL_CAPACITY_WATTS / 1000,
        ) +
        relativeDifference(
          kit.usableBatteryKwh,
          requirements.usableBatteryKwh,
          BATTERY_MODULE_CAPACITY_KWH,
        );
      return score(left.kit) - score(right.kit) || left.kit.price - right.kit.price;
    })[0]?.kit ?? null
  );
}

export function SolarCalculatorClient({
  kits,
  products,
  siteSettings,
}: Props) {
  const { addItem, isHydrated, items: cartItems, setIsOpen } = useCart();
  const { notify } = useToast();
  const [mode, setMode] = useState<"appliance" | "monthlyBill">("appliance");
  const [appliances, setAppliances] = useState<SolarApplianceLoad[]>(() =>
    SOLAR_APPLIANCE_PRESETS.filter((preset) =>
      INITIAL_PRESET_IDS.has(preset.id),
    ).map(createPresetLoad),
  );
  const [monthlyBillKes, setMonthlyBillKes] = useState(15000);
  const [nighttimeBackupPercent, setNighttimeBackupPercent] = useState(55);
  const [autonomyHours, setAutonomyHours] = useState(
    DEFAULT_BACKUP_AUTONOMY_HOURS,
  );
  const [solarResourceProfileId, setSolarResourceProfileId] =
    useState<SolarResourceProfileId>(SOLAR_RESOURCE_PROFILES[0].id);
  const [systemArchitecture, setSystemArchitecture] =
    useState<SolarSystemArchitecture>("HYBRID_BACKUP");
  const [tariffKesPerKwh, setTariffKesPerKwh] = useState(
    DEFAULT_TARIFF_KES_PER_KWH,
  );
  const [presetSearch, setPresetSearch] = useState("");
  const [customName, setCustomName] = useState("");
  const [customElectricalValue, setCustomElectricalValue] = useState("100");
  const [customElectricalUnit, setCustomElectricalUnit] =
    useState<ElectricalUnit>("WATTS");
  const selectedSolarResourceProfile =
    SOLAR_RESOURCE_PROFILES.find(
      (profile) => profile.id === solarResourceProfileId,
    ) ?? SOLAR_RESOURCE_PROFILES[0];

  const recommendation = useMemo<SolarSystemRecommendation>(() => {
    if (mode === "appliance") {
      return calculateSolarSystem({
        mode: "appliance",
        appliances,
        desiredBackupAutonomyHours: autonomyHours,
        tariffKesPerKwh,
        peakSunHours: selectedSolarResourceProfile.peakSunHours,
        systemArchitecture,
      });
    }

    return calculateSolarSystem({
      mode: "monthlyBill",
      monthlyBillKes,
      nighttimeBackupRatio: nighttimeBackupPercent / 100,
      desiredBackupAutonomyHours: autonomyHours,
      tariffKesPerKwh,
      peakSunHours: selectedSolarResourceProfile.peakSunHours,
      systemArchitecture,
    });
  }, [
    appliances,
    autonomyHours,
    mode,
    monthlyBillKes,
    nighttimeBackupPercent,
    tariffKesPerKwh,
    selectedSolarResourceProfile.peakSunHours,
    systemArchitecture,
  ]);
  const calculatedBom = useMemo<CalculatedBom>(
    () => buildCalculatedBom(recommendation, products),
    [products, recommendation],
  );
  const equipmentBomItems = calculatedBom.items.filter(
    (item) => item.section === "EQUIPMENT",
  );
  const bosBomItems = calculatedBom.items.filter(
    (item) => item.section === "BOS",
  );

  const selectedPresetIds = useMemo(
    () => new Set(appliances.map((appliance) => appliance.id)),
    [appliances],
  );
  const filteredPresetGroups = useMemo(() => {
    const query = presetSearch.trim().toLowerCase();
    return APPLIANCE_PRESET_GROUPS.map((group) => ({
      ...group,
      appliances: group.appliances.filter((preset) =>
        !query ||
        preset.name.toLowerCase().includes(query) ||
        preset.id.toLowerCase().includes(query),
      ),
    })).filter((group) => group.appliances.length > 0);
  }, [presetSearch]);
  const customValue = Number(customElectricalValue);
  const convertedCustomWatts =
    customElectricalValue.trim() !== "" &&
    Number.isFinite(customValue) &&
    customValue >= 0
      ? convertElectricalUnit({ unit: customElectricalUnit, value: customValue })
      : null;
  const siteSurveyKva = recommendation.exceedsStandardInverterRange
    ? recommendation.requiredInverterKva
    : recommendation.recommendedInverterKva;
  const kitRequirements = {
    inverterKva: siteSurveyKva,
    photovoltaicKw: recommendation.recommendedSolarArrayKw,
    usableBatteryKwh:
      systemArchitecture === "GRID_TIE_SAVINGS"
        ? 0
        : recommendation.nighttimeBackupKwh,
  };
  const hasUsage = recommendation.dailyEnergyKwh > 0;
  const recommendedKit = useMemo(
    () =>
      hasUsage
        ? closestKit(kits, kitRequirements, systemArchitecture)
        : null,
    [
      hasUsage,
      kits,
      kitRequirements.inverterKva,
      kitRequirements.photovoltaicKw,
      kitRequirements.usableBatteryKwh,
      systemArchitecture,
    ],
  );
  const recommendedKitCapacityKva =
    recommendedKit?.inverterCapacityKva ?? 0;
  const recommendedKitUnavailableComponents =
    recommendedKit?.components.filter(
      (component) =>
        !component.active || component.stockCount < component.quantity,
    ) ?? [];
  const canAddRecommendedKit =
    isHydrated &&
    recommendedKit !== null &&
    recommendedKitUnavailableComponents.length === 0;
  const kitsWithInactiveComponents = kits.filter((kit) =>
    kit.components.some((component) => !component.active),
  ).length;
  const availableBomItems = calculatedBom.items.filter((item) => {
    const cartItem = cartItems.find(
      (cartEntry) =>
        cartEntry.itemType === "PRODUCT" &&
        cartEntry.id === item.productId,
    );
    return (
      item.stockCount >= item.quantity + (cartItem?.quantity ?? 0) &&
      item.quantity > 0
    );
  });
  const excludedBomItems = calculatedBom.items.filter(
    (item) => !availableBomItems.includes(item),
  );
  const bomStockConflicts = calculatedBom.items.filter((item) => {
    const cartItem = cartItems.find(
      (cartEntry) =>
        cartEntry.itemType === "PRODUCT" &&
        cartEntry.id === item.productId,
    );
    return (
      !item.inStock ||
      item.quantity + (cartItem?.quantity ?? 0) > item.stockCount
    );
  });
  const inverterBomItem = calculatedBom.items.find(
    (item) => item.inverterCapacityKva !== undefined,
  );
  const headlineInverterKva = calculatedBom.requiresCustomQuotation
    ? recommendation.recommendedInverterKva
    : calculatedBom.matchedInverterKva ??
      recommendation.recommendedInverterKva;
  const inverterKpiBadge =
    calculatedBom.inverterMatchStatus === "STEPPED_UP"
      ? "Catalog step-up"
      : calculatedBom.requiresCustomQuotation
        ? "Custom / Parallel System — Engineering Quote Required"
        : undefined;
  const requiresQuoteOrStockReview =
    calculatedBom.requiresCustomQuotation ||
    calculatedBom.unmatchedItems.length > 0 ||
    calculatedBom.items.some((item) => !item.inStock) ||
    bomStockConflicts.length > 0;
  const canAddCalculatedBom = isHydrated && availableBomItems.length > 0;

  function togglePreset(preset: (typeof SOLAR_APPLIANCE_PRESETS)[number]) {
    setAppliances((current) =>
      current.some((appliance) => appliance.id === preset.id)
        ? current.filter((appliance) => appliance.id !== preset.id)
        : [...current, createPresetLoad(preset)],
    );
  }

  function updateAppliance(
    id: string,
    field: ApplianceNumberField,
    value: number,
  ) {
    const bounds: Record<ApplianceNumberField, [number, number]> = {
      watts: [0, 100000],
      quantity: [1, 100],
      daytimeHours: [0, 24],
      nighttimeBackupHours: [0, 24],
      surgeFactor: [1, 10],
    };
    setAppliances((current) =>
      current.map((appliance) => {
        if (appliance.id !== id) {
          return appliance;
        }
        const [min, max] = bounds[field];
        const hoursMax =
          field === "daytimeHours"
            ? 24 - appliance.nighttimeBackupHours
            : field === "nighttimeBackupHours"
              ? 24 - appliance.daytimeHours
              : max;
        const boundedValue = Math.min(hoursMax, Math.max(min, value));
        const normalizedValue =
          field === "quantity" ? Math.round(boundedValue) : boundedValue;
        return { ...appliance, [field]: normalizedValue };
      }),
    );
  }

  function updateSurgeCategory(id: string, category: ApplianceSurgeCategory) {
    setAppliances((current) =>
      current.map((appliance) =>
        appliance.id === id
          ? {
              ...appliance,
              surgeCategory: category,
              surgeFactor: SURGE_CATEGORY_FACTORS[category],
            }
          : appliance,
      ),
    );
  }

  function addCustomAppliance() {
    if (convertedCustomWatts === null) {
      return;
    }
    setAppliances((current) => [
      ...current,
      {
        id: `custom-${crypto.randomUUID()}`,
        name: customName.trim() || "Custom appliance",
        watts: convertedCustomWatts,
        quantity: 1,
        daytimeHours: 2,
        nighttimeBackupHours: 0,
        dutyCycle: 1,
        surgeFactor: 1,
        surgeCategory: "ELECTRONIC",
      },
    ]);
    setCustomName("");
  }

  function updateCustomApplianceName(id: string, name: string) {
    setAppliances((current) =>
      current.map((appliance) =>
        appliance.id === id ? { ...appliance, name } : appliance,
      ),
    );
  }

  function addRecommendedKitToCart() {
    if (!recommendedKit || !canAddRecommendedKit) {
      notify({
        kind: "error",
        title: "This kit is not currently available",
        description:
          "It does not fully meet the estimate or all of its components are not in stock.",
      });
      return;
    }

    const includedItemsSummary = recommendedKit.components.map(
      (component) => `${component.quantity} × ${component.name}`,
    );
    const added = addItem({
      itemType: "KIT",
      id: recommendedKit.id,
      slug: recommendedKit.slug,
      name: recommendedKit.name,
      unitPriceKes: recommendedKit.price,
      quantity: 1,
      includedItemsSummary,
    });

    if (!added) {
      notify({ kind: "error", title: "This kit has reached the cart quantity limit." });
      return;
    }

    notify({ kind: "success", title: `${recommendedKit.name} added to your cart.` });
    setIsOpen(true);
  }

  function addCalculatedBomToCart() {
    if (!isHydrated) {
      return;
    }
    if (availableBomItems.length === 0) {
      notify({
        kind: "error",
        title: "No complete BOM items are currently in stock.",
        description: "Book a site survey to review the design.",
      });
      return;
    }

    for (const item of availableBomItems) {
      const added = addItem({
        itemType: "PRODUCT",
        id: item.productId,
        slug: item.slug,
        name: item.name,
        unitPriceKes: item.unitPriceKes,
        quantity: item.quantity,
        maxStock: item.stockCount,
      });
      if (!added) {
        notify({ kind: "error", title: `Could not add ${item.name} to the cart.` });
        return;
      }
    }

    notify({
      kind: "success",
      title: `${availableBomItems.length} available BOM items added to cart.`,
    });
    if (
      excludedBomItems.length > 0 ||
      calculatedBom.unmatchedItems.length > 0
    ) {
      notify({
        kind: "warning",
        title: "Some items need review",
        description:
          "Out-of-stock and custom items were left out. They can be confirmed during the site survey.",
      });
    }
    setIsOpen(true);
  }

  const surveyParams = new URLSearchParams({
    kva: siteSurveyKva.toFixed(1),
    batteryKwh: recommendation.recommendedBatteryKwh.toFixed(2),
    solarKw: recommendation.recommendedSolarArrayKw.toFixed(2),
    kitSlug: recommendedKit?.slug ?? "",
    systemVoltageV: String(recommendation.systemVoltageV),
    systemArchitecture,
    dailyEnergyKwh: recommendation.dailyEnergyKwh.toFixed(2),
    peakSunHours: recommendation.peakSunHours.toFixed(1),
    inverterSku: inverterBomItem?.sku ?? "",
    inverterMatchStatus: calculatedBom.inverterMatchStatus,
    customQuoteRequired: String(requiresQuoteOrStockReview),
    designNotes: [
      `${systemArchitecture} architecture`,
      `${recommendation.systemVoltageV} V DC system bus`,
      `${recommendation.dailyEnergyKwh.toFixed(2)} kWh/day duty-cycled energy`,
      `${recommendation.peakSunHours.toFixed(1)} peak sun hours`,
      `PV requirement ${calculatedBom.requiredSolarArrayKw.toFixed(2)} kW; catalog match ${calculatedBom.selectedPanelCount} × ${calculatedBom.selectedPanelWatts ?? "unmatched"} W (${(calculatedBom.selectedArrayWatts / 1000).toFixed(2)} kW)`,
      `Usable battery requirement ${calculatedBom.requiredUsableBatteryKwh.toFixed(2)} kWh`,
      "Preliminary solar cable allowance is 20 m per panel; verify route length during survey",
      `${Math.round(recommendation.continuousLoadWatts)} W continuous and ${Math.round(recommendation.peakSurgeWatts)} W peak surge load`,
      `${recommendation.inverterUtilizationPercent.toFixed(1)}% calculated inverter utilization`,
      inverterBomItem
        ? `matched inverter ${inverterBomItem.sku} (${inverterBomItem.inverterCapacityKva} kVA)`
        : `${recommendation.recommendedInverterKva} kVA inverter requires custom engineering`,
      `BOM matches: ${calculatedBom.items.map((item) => `${item.quantity} × ${item.name} [${item.section}]`).join(", ") || "none"}`,
      `Catalog exclusions: ${[
        ...excludedBomItems.map(
          (item) =>
            `${item.quantity} × ${item.name} (${item.stockCount} in stock)`,
        ),
        ...calculatedBom.missingProducts,
        ...calculatedBom.unmatchedItems,
      ].join("; ") || "none"}`,
      requiresQuoteOrStockReview ? "custom quote or stock review requested" : "",
    ]
      .filter(Boolean)
      .join("; ")
      .slice(0, 3500),
  });
  const surveyHref = `/book-survey?${surveyParams.toString()}`;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <header className="mx-auto max-w-3xl text-center print:hidden">
        <Badge
          className="border-brand-border bg-brand-soft text-brand-ink"
          variant="outline"
        >
          Solar Calculator
        </Badge>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">
          Estimate the system your appliances need.
        </h1>
        <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg">
          Add the appliances you use, set their hours, and see an estimated
          inverter, battery, panel count, and equipment list.
        </p>
      </header>

      <div className="mt-8 flex flex-wrap justify-center gap-2" role="group" aria-label="Calculator mode">
        <Button
          aria-pressed={mode === "appliance"}
          className={
            mode === "appliance"
              ? "rounded-full bg-slate-950 text-white hover:bg-slate-800"
              : "rounded-full border-slate-200 bg-white text-slate-700"
          }
          onClick={() => setMode("appliance")}
          type="button"
          variant={mode === "appliance" ? "default" : "outline"}
        >
          Appliance Load Builder
        </Button>
        <Button
          aria-pressed={mode === "monthlyBill"}
          className={
            mode === "monthlyBill"
              ? "rounded-full bg-slate-950 text-white hover:bg-slate-800"
              : "rounded-full border-slate-200 bg-white text-slate-700"
          }
          onClick={() => setMode("monthlyBill")}
          type="button"
          variant={mode === "monthlyBill" ? "default" : "outline"}
        >
          Monthly KPLC Bill Estimator
        </Button>
      </div>

      {hasUsage ? (
        <SmartPromptBanner
          className="mx-auto mt-6 max-w-4xl"
          description="This calculator is an estimate. A site visit confirms roof, wiring, and final equipment sizing; if a standard kit does not fit, the survey request can also start a custom quote review."
          primaryAction={{
            href: surveyHref,
            label: requiresQuoteOrStockReview
              ? "Book a survey and request a quote"
              : "Book a site survey",
          }}
          secondaryAction={{ href: "/shop", label: "Browse equipment" }}
          title="Turn this estimate into a site-specific plan"
          variant={requiresQuoteOrStockReview ? "warning" : "default"}
        />
      ) : null}

      <div className="calculator-layout mt-8 grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1.35fr)_minmax(340px,0.85fr)]">
        <Card className="overflow-hidden border-slate-200 bg-white py-0 shadow-sm print:hidden">
          <CardHeader className="border-b border-slate-100 bg-slate-50 px-5 py-5 sm:px-7">
            <CardTitle className="text-xl text-slate-950">
              {mode === "appliance"
                ? "Enter your appliances"
                : "Estimate from your KPLC bill"}
            </CardTitle>
            <p className="text-sm leading-6 text-slate-600">
              {mode === "appliance"
                ? "Choose the appliances to back up and enter how many hours they run."
                : "Enter a typical bill and the share of use you need during an outage."}
            </p>
          </CardHeader>
          <CardContent className="space-y-6 px-5 py-6 sm:px-7">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                Solar Irradiance Estimate
                <select
                  className="h-10 w-full min-w-0 rounded-md border border-input bg-white px-3 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  onChange={(event) =>
                    setSolarResourceProfileId(
                      event.currentTarget.value as SolarResourceProfileId,
                    )
                  }
                  value={solarResourceProfileId}
                >
                  {SOLAR_RESOURCE_PROFILES.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.label}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] leading-4 text-slate-500">
                  Service coverage:{" "}
                  {siteSettings.serviceCounties.join(" · ")}. Choose the
                  closest resource estimate for your site; a survey confirms
                  final sizing.
                </span>
              </label>
              <label className="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                System Architecture
                <select
                  className="h-10 w-full min-w-0 rounded-md border border-input bg-white px-3 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  onChange={(event) =>
                    setSystemArchitecture(
                      event.currentTarget.value as SolarSystemArchitecture,
                    )
                  }
                  value={systemArchitecture}
                >
                  {SYSTEM_ARCHITECTURES.map((architecture) => (
                    <option key={architecture.id} value={architecture.id}>
                      {architecture.label}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] leading-4 text-slate-500">
                  {
                    SYSTEM_ARCHITECTURES.find(
                      (architecture) => architecture.id === systemArchitecture,
                    )?.description
                  }
                </span>
              </label>
            </div>
            {mode === "appliance" ? (
              <>
                <div>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-slate-900">
                        Quick-Add Appliance
                      </h2>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        Search generic load baselines, then adjust every appliance to match your equipment.
                      </p>
                    </div>
                  </div>

                  <Input
                    aria-label="Search quick-add appliances"
                    className="mt-4 h-10"
                    onChange={(event) => setPresetSearch(event.currentTarget.value)}
                    placeholder="Search appliances, e.g. pump, freezer, TV..."
                    type="search"
                    value={presetSearch}
                  />

                  <div className="mt-5 space-y-6">
                    {filteredPresetGroups.map((group) => (
                      <section key={group.id}>
                        <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                          {group.label}
                        </h3>
                        <div className="grid gap-3 md:grid-cols-2">
                          {group.appliances.map((preset) => {
                            const selected = appliances.find(
                              (appliance) => appliance.id === preset.id,
                            );

                            return (
                              <div
                                className={cn(
                                  "rounded-xl border p-4 transition",
                                  selected
                                    ? "border-brand bg-brand-soft"
                                    : "border-slate-200 bg-white",
                                )}
                                key={preset.id}
                              >
                                <label className="flex cursor-pointer items-start gap-3">
                                  <input
                                    checked={selectedPresetIds.has(preset.id)}
                                    className="mt-1 size-4 accent-brand"
                                    onChange={() => togglePreset(preset)}
                                    type="checkbox"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-sm font-semibold text-slate-900">
                                        {preset.name}
                                      </span>
                                      <span className="text-xs font-medium text-slate-500">
                                        {preset.watts} W · {preset.surgeFactor}× surge
                                      </span>
                                    </span>
                                    <span className="mt-1 block text-xs text-slate-500">
                                      {preset.daytimeHours}h day ·{" "}
                                      {preset.nighttimeBackupHours}h night ·{" "}
                                      {Math.round(preset.dutyCycle * 100)}% duty
                                    </span>
                                  </span>
                                </label>
                                {selected ? (
                                  <ApplianceEditorFields
                                    appliance={selected}
                                    onNumberChange={(field, value) =>
                                      updateAppliance(preset.id, field, value)
                                    }
                                    onSurgeCategoryChange={(category) =>
                                      updateSurgeCategory(preset.id, category)
                                    }
                                  />
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                    {filteredPresetGroups.length === 0 ? (
                      <SmartPromptBanner
                        description="Use the custom appliance builder below to enter a load that is not in the quick-add list."
                        title="No appliances match that search"
                      />
                    ) : null}
                  </div>
                </div>

                <section className="rounded-xl border border-brand-border bg-brand-soft p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Plus aria-hidden="true" className="size-4 text-brand-ink" />
                    <h2 className="font-semibold text-slate-900">
                      Custom Appliance Builder
                    </h2>
                  </div>
                  <p className="mb-4 text-xs leading-5 text-slate-600">
                    Enter the appliance rating in watts, amps, or horsepower.
                  </p>
                  <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-12">
                    <label className="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600 sm:col-span-5">
                      Appliance name
                      <Input
                        className="h-10 w-full min-w-0 bg-white text-sm font-medium"
                        onChange={(event) => setCustomName(event.currentTarget.value)}
                        placeholder="e.g. 2HP borehole pump"
                        value={customName}
                      />
                    </label>
                    <label className="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600 sm:col-span-3">
                      Electrical value
                      <Input
                        className="h-10 w-full min-w-0 bg-white text-sm font-medium"
                        min={0}
                        onChange={(event) =>
                          setCustomElectricalValue(event.currentTarget.value)
                        }
                        step="any"
                        type="number"
                        value={customElectricalValue}
                      />
                    </label>
                    <label className="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600 sm:col-span-2">
                      Unit
                      <select
                        className="h-10 w-full min-w-0 rounded-md border border-input bg-white px-3 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        onChange={(event) =>
                          setCustomElectricalUnit(event.currentTarget.value as ElectricalUnit)
                        }
                        value={customElectricalUnit}
                      >
                        <option value="WATTS">Watts (W)</option>
                        <option value="AMPS">Amps (A)</option>
                        <option value="HP">Horsepower (HP)</option>
                      </select>
                    </label>
                    <Button
                      className="h-10 w-full sm:col-span-2"
                      disabled={convertedCustomWatts === null}
                      onClick={addCustomAppliance}
                      type="button"
                    >
                      Add
                    </Button>
                  </div>
                  <div className="mt-3 w-fit min-w-48 rounded-md border border-brand-border bg-white px-3 py-2">
                    <span className="block text-[11px] font-medium text-slate-500">
                      Converted watts
                    </span>
                    <span className="text-sm font-bold text-brand-ink">
                      {convertedCustomWatts === null
                        ? "Enter a valid value"
                        : `${convertedCustomWatts.toLocaleString()} W`}
                    </span>
                  </div>
                </section>

                {appliances.some((appliance) => appliance.id.startsWith("custom-")) ? (
                  <div className="space-y-3">
                    <h2 className="font-semibold text-slate-900">
                      Custom appliances
                    </h2>
                    {appliances
                      .filter((appliance) => appliance.id.startsWith("custom-"))
                      .map((appliance) => (
                        <div
                          className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4"
                          key={appliance.id}
                        >
                          <div className="flex items-center gap-3">
                            <label className="min-w-0 flex-1 text-xs font-medium text-slate-600">
                              Appliance name
                              <Input
                                className="mt-1.5 h-9 bg-white text-sm"
                                onChange={(event) =>
                                  updateCustomApplianceName(
                                    appliance.id,
                                    event.currentTarget.value,
                                  )
                                }
                                value={appliance.name}
                              />
                            </label>
                            <Button
                              aria-label={`Remove ${appliance.name}`}
                              className="mt-5 size-9 shrink-0"
                              onClick={() =>
                                setAppliances((current) =>
                                  current.filter((item) => item.id !== appliance.id),
                                )
                              }
                              size="icon"
                              type="button"
                              variant="ghost"
                            >
                              <Trash2 aria-hidden="true" className="size-4" />
                            </Button>
                          </div>
                          <ApplianceEditorFields
                            appliance={appliance}
                            onNumberChange={(field, value) =>
                              updateAppliance(appliance.id, field, value)
                            }
                            onSurgeCategoryChange={(category) =>
                              updateSurgeCategory(appliance.id, category)
                            }
                          />
                        </div>
                      ))}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2">
                <NumberField
                  label="Monthly KPLC bill (KES)"
                  max={10000000}
                  min={0}
                  onChange={setMonthlyBillKes}
                  step={500}
                  value={monthlyBillKes}
                />
                <NumberField
                  label="Nighttime backup share (%)"
                  max={100}
                  min={0}
                  onChange={setNighttimeBackupPercent}
                  step={5}
                  value={nighttimeBackupPercent}
                />
                <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-950 sm:col-span-2">
                  A bill cannot show which appliances start together. For a
                  closer inverter estimate, list those appliances in the other tab.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <NumberField
                label="Backup autonomy (hours)"
                max={72}
                min={0}
                onChange={setAutonomyHours}
                step={1}
                value={autonomyHours}
              />
              <NumberField
                label="Electricity tariff (KES/kWh)"
                max={1000}
                min={0.01}
                onChange={setTariffKesPerKwh}
                step={0.5}
                value={tariffKesPerKwh}
              />
            </div>
          </CardContent>
        </Card>

        <aside className="space-y-5 xl:sticky xl:top-24">
          <Card className="print-estimate border-slate-800 bg-slate-950 py-0 text-white shadow-lg shadow-slate-950/10">
            <CardHeader className="border-b border-white/10 px-5 py-5">
              <p className="hidden text-sm font-bold print:block">
                {siteSettings.companyName} · Solar Engineering Estimate
              </p>
              <p className="hidden text-xs text-slate-300 print:block">
                {siteSettings.tagline}
              </p>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
                Engineered Bill of Materials
              </p>
              <CardTitle className="mt-1 text-lg text-white">
                Engineered Bill of Materials (Live Catalog Prices)
              </CardTitle>
              <Button
                className="mt-3 w-fit bg-white text-slate-900 hover:bg-slate-100 print:hidden"
                onClick={() => window.print()}
                size="sm"
                type="button"
                variant="outline"
              >
                <Printer aria-hidden="true" className="size-4" />
                Print / Save Estimate
              </Button>
            </CardHeader>
            <CardContent className="space-y-3 px-5 py-5">
              <p className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs leading-5 text-slate-300">
                {SYSTEM_ARCHITECTURES.find(
                  (architecture) => architecture.id === systemArchitecture,
                )?.label}{" "}
                · {selectedSolarResourceProfile.label}
              </p>
              {recommendation.advisoryNotices.length > 0 ? (
                <div
                  aria-label="Engineering advisories"
                  className="rounded-lg border border-amber-300/40 bg-amber-300/10 p-3 text-amber-100"
                  role="status"
                >
                  <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-200">
                    <TriangleAlert aria-hidden="true" className="size-4" />
                    Engineering advisories
                  </p>
                  <ul className="space-y-1.5 text-xs leading-5">
                    {recommendation.advisoryNotices.map((notice) => (
                      <li key={notice}>{notice}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <SummaryMetric
                accent="brand"
                icon={Zap}
                label="Recommended inverter"
                value={formatKva(headlineInverterKva)}
                detail={calculatedBom.inverterMatchExplanation}
                badge={inverterKpiBadge}
              />
              <SummaryMetric
                accent="slate"
                detail={`${Math.round(recommendation.continuousLoadWatts).toLocaleString()} W continuous load / ${Math.round(recommendation.recommendedInverterKva * 800).toLocaleString()} W nominal continuous inverter output`}
                icon={Zap}
                label="Inverter utilization"
                value={`${recommendation.inverterUtilizationPercent.toFixed(1)}%`}
              />
              <SummaryMetric
                accent="slate"
                detail={
                  recommendation.batteryModuleCount > 0
                    ? "Compatible with the 51.2 V LiFePO₄ battery bank."
                    : "Nominal DC design bus for the selected inverter."
                }
                icon={BatteryCharging}
                label="System nominal bus"
                value={`${recommendation.systemVoltageV} V DC`}
              />
              <SummaryMetric
                accent="slate"
                detail={
                  recommendation.batteryModuleCount > 0
                    ? `${recommendation.batteryModuleCount} × ${BATTERY_MODULE_CAPACITY_KWH} kWh nominal; 80% usable DoD`
                    : systemArchitecture === "GRID_TIE_SAVINGS"
                      ? "Grid-tie architecture requires no battery storage."
                      : "No nighttime backup load is currently sized."
                }
                icon={BatteryCharging}
                label="Battery bank"
                value={
                  recommendation.recommendedBatteryKwh > 0
                    ? `${recommendation.recommendedBatteryKwh.toFixed(2)} kWh nominal / ${recommendation.usableBatteryKwh.toFixed(2)} usable`
                    : "0 kWh"
                }
              />
              <SummaryMetric
                detail={`${recommendation.estimatedPanelCount} × 550 W panels`}
                icon={Sun}
                label="Solar array"
                value={`${recommendation.recommendedSolarArrayKw.toFixed(2)} kW`}
              />
              <SummaryMetric
                accent="brand"
                detail={
                  systemArchitecture === "GRID_TIE_SAVINGS"
                    ? "Daytime consumption only for grid-tie sizing."
                    : "Includes compressor duty cycles and the full modeled day/night load."
                }
                icon={Sun}
                label="Duty-Cycled Daily Energy"
                value={`${recommendation.dailyEnergyKwh.toFixed(2)} kWh/day`}
              />
              <SummaryMetric
                accent="slate"
                detail="Conservative simultaneous appliance-start estimate"
                icon={Zap}
                label="Peak surge rating"
                value={`${Math.round(recommendation.peakSurgeWatts).toLocaleString()} W`}
              />
              <SummaryMetric
                accent="brand"
                detail={`${recommendation.estimatedMonthlyEnergyKwh.toFixed(0)} kWh/month modeled`}
                icon={CircleDollarSign}
                label="Estimated monthly KPLC savings"
                value={formatKes(recommendation.estimatedMonthlySavingsKes)}
              />

              <section
                aria-label="Balance of system and installation checklist"
                className="rounded-xl border border-brand/30 bg-brand/10 p-4 text-slate-100"
              >
                <h3 className="text-sm font-bold text-white">
                  Balance of System &amp; Installation Checklist
                </h3>
                <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-200">
                  <li>
                    <span className="font-semibold text-white">
                      PV strings:
                    </span>{" "}
                    {recommendation.pvStringSizing}
                  </li>
                  <li>
                    <span className="font-semibold text-white">
                      MPPT current:
                    </span>{" "}
                    {systemArchitecture === "GRID_TIE_SAVINGS"
                      ? "Confirm the grid-tie inverter MPPT input voltage/current limits against the final panel string design."
                      : `~${recommendation.requiredMpptChargeCurrentA} A at ${recommendation.systemVoltageV} V DC (includes a 25% sizing margin).`}
                  </li>
                  <li>
                    <span className="font-semibold text-white">
                      AC/DC surge protection (SPD):
                    </span>{" "}
                    Required.
                  </li>
                  <li>
                    <span className="font-semibold text-white">
                      DC isolator:
                    </span>{" "}
                    Required.
                  </li>
                  <li>
                    <span className="font-semibold text-white">
                      Battery breaker:
                    </span>{" "}
                    {recommendation.batteryBreakerAmps === null
                      ? systemArchitecture === "GRID_TIE_SAVINGS"
                        ? "Not required for grid-tie-only architecture."
                        : "No battery bank is currently sized."
                      : `~${recommendation.batteryBreakerAmps} A at ${recommendation.systemVoltageV} V DC.`}
                  </li>
                  <li>
                    <span className="font-semibold text-white">
                      Indicative roof area:
                    </span>{" "}
                    ~{recommendation.roofAreaM2.toFixed(1)} m² (
                    {SOLAR_PANEL_ROOF_AREA_M2} m² per 550 W panel).
                  </li>
                </ul>
              </section>

              <section
                aria-label="Itemized engineered bill of materials"
                className="rounded-xl border border-white/15 bg-white/5 p-4"
              >
                <h3 className="text-sm font-bold text-white">
                  Equipment
                </h3>
                <ul className="mt-2 divide-y divide-white/10">
                  {equipmentBomItems.map((item) => (
                    <li
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3"
                      key={item.productId}
                    >
                      <div className="min-w-0">
                        <Link
                          className="text-xs font-semibold text-brand hover:underline"
                          href={`/shop/${item.slug}`}
                        >
                          {item.quantity} × {item.name}
                        </Link>
                        <p className="mt-1 break-all text-[11px] text-slate-400">
                          SKU: {item.sku} ·{" "}
                          {item.inStock
                            ? `${item.stockCount} in stock`
                            : `Only ${item.stockCount} in stock`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-300">
                          {formatKes(item.unitPriceKes)} each
                        </p>
                        <p className="mt-1 text-xs font-bold text-white">
                          {formatKes(item.lineTotalKes)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>

                <h3 className="mt-4 border-t border-white/10 pt-4 text-sm font-bold text-white">
                  Balance of System
                </h3>
                <ul className="mt-2 divide-y divide-white/10">
                  {bosBomItems.map((item) => (
                    <li
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3"
                      key={item.productId}
                    >
                      <div className="min-w-0">
                        <Link
                          className="text-xs font-semibold text-brand hover:underline"
                          href={`/shop/${item.slug}`}
                        >
                          {item.quantity} × {item.name}
                        </Link>
                        <p className="mt-1 break-all text-[11px] text-slate-400">
                          SKU: {item.sku} ·{" "}
                          {item.inStock
                            ? `${item.stockCount} in stock`
                            : `Only ${item.stockCount} in stock`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-300">
                          {formatKes(item.unitPriceKes)} each
                        </p>
                        <p className="mt-1 text-xs font-bold text-white">
                          {formatKes(item.lineTotalKes)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>

                {calculatedBom.unmatchedItems.length > 0 ? (
                  <div
                    className="mt-3 rounded-lg border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-5 text-amber-100"
                    role="status"
                  >
                    <Badge
                      className="border-amber-300 bg-amber-300/10 text-amber-100"
                      variant="outline"
                    >
                      Custom Quote / Special Order
                    </Badge>
                    <ul className="mt-2 space-y-1">
                      {calculatedBom.unmatchedItems.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {bomStockConflicts.length > 0 ? (
                  <p className="mt-3 rounded-lg border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-5 text-amber-100">
                    Some quantities cannot be supplied from current stock.
                    Only complete in-stock line items can be added below.
                  </p>
                ) : null}
                {excludedBomItems.length > 0 ||
                calculatedBom.missingProducts.length > 0 ||
                calculatedBom.unmatchedItems.length > 0 ? (
                  <p className="mt-3 rounded-lg border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-5 text-amber-100">
                    Out-of-stock, missing, or custom-sized items are excluded
                    from the cart. We can confirm them during the site survey.
                  </p>
                ) : null}

                <dl className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs">
                  <div className="flex justify-between gap-3 text-slate-300">
                    <dt>Equipment subtotal</dt>
                    <dd className="font-semibold text-white">
                      {formatKes(calculatedBom.equipmentSubtotalKes)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 text-slate-300">
                    <dt>BOS subtotal</dt>
                    <dd className="font-semibold text-white">
                      {formatKes(calculatedBom.bosSubtotalKes)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 border-t border-white/10 pt-2 text-sm font-bold text-white">
                    <dt>Estimated hardware total</dt>
                    <dd>{formatKes(calculatedBom.estimatedHardwareTotalKes)}</dd>
                  </div>
                  <div className="grid gap-1 pt-1 text-slate-300">
                    <dt>Indicative installation &amp; commissioning (12%–18%)</dt>
                    <dd className="font-semibold text-white">
                      {formatKes(
                        calculatedBom.estimatedInstallationRangeKes.minKes,
                      )}{" "}
                      –{" "}
                      {formatKes(
                        calculatedBom.estimatedInstallationRangeKes.maxKes,
                      )}
                    </dd>
                    <dd className="text-[11px] leading-4 text-slate-400">
                      Estimate only; we confirm the price after a site visit.
                    </dd>
                  </div>
                </dl>
                <div className="hidden border-t border-white/10 pt-3 text-[11px] leading-5 text-slate-300 print:block">
                  <p>{siteSettings.supportPhone}</p>
                  <p>{siteSettings.supportEmail}</p>
                  {siteSettings.mpesaPaybillOrTill ? (
                    <p>{siteSettings.mpesaPaybillOrTill}</p>
                  ) : null}
                  <p>{siteSettings.epraLicenseNumber}</p>
                  <p>{siteSettings.serviceCounties.join(" · ")}</p>
                </div>

                {requiresQuoteOrStockReview ? (
                  <Button
                    asChild
                    className="mt-4 w-full bg-brand text-brand-ink hover:bg-brand-hover"
                  >
                    <Link href={surveyHref}>
                      Book Site Survey &amp; Request Custom Quote
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </Button>
                ) : null}
                <Button
                  className={cn(
                    "mt-4 w-full disabled:cursor-not-allowed disabled:opacity-50",
                    requiresQuoteOrStockReview
                      ? "border-white/30 bg-white/10 text-white hover:bg-white/15"
                      : "bg-brand text-brand-ink hover:bg-brand-hover",
                  )}
                  disabled={!canAddCalculatedBom}
                  onClick={addCalculatedBomToCart}
                  type="button"
                  variant={requiresQuoteOrStockReview ? "outline" : "default"}
                >
                  <ShoppingCart aria-hidden="true" className="size-4" />
                  {availableBomItems.length > 0
                    ? "Add In-Stock BOM Items to Cart"
                    : "No Complete BOM Items In Stock"}
                </Button>
              </section>

              {recommendation.exceedsStandardInverterRange ? (
                <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs leading-5 text-amber-100">
                  Estimated demand exceeds the listed 20 kVA inverter sizes.
                  This needs an engineered multi-inverter design.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card className="border-brand-border bg-brand-soft/70 py-0 shadow-sm print:hidden">
            <CardHeader className="px-5 py-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-ink">
                    Closest Pre-Built Solar Kit
                  </p>
                  <CardTitle className="mt-1 text-lg text-slate-950">
                    Closest Ready-Made Catalog Bundle
                  </CardTitle>
                </div>
                {recommendedKit ? (
                  <Badge
                    className={
                      recommendedKitUnavailableComponents.length === 0
                        ? "border-brand-border bg-white text-brand-ink"
                        : "border-amber-300 bg-amber-50 text-amber-900"
                    }
                    variant="outline"
                  >
                    {recommendedKitUnavailableComponents.length > 0
                      ? "Check kit stock"
                      : "Closest adequate fit"}
                  </Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              {recommendedKit ? (
                <>
                  <h2 className="text-lg font-bold text-slate-950">
                    {recommendedKit.name}
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    {recommendedKit.description}
                  </p>
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-y border-brand-border py-3">
                    <div>
                      <p className="text-xs text-slate-500">Bundle price</p>
                      <p className="text-lg font-bold text-slate-950">
                        {formatKes(recommendedKit.price)}
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-brand-ink">
                      {formatKva(recommendedKitCapacityKva)}
                    </p>
                  </div>
                  <p className="mt-3 text-xs leading-5 text-slate-600">
                    Calculated: {formatKva(siteSurveyKva)} ·{" "}
                    {kitRequirements.usableBatteryKwh.toFixed(2)} kWh usable
                    battery · {recommendation.recommendedSolarArrayKw.toFixed(2)}{" "}
                    kW PV.
                    <br />
                    Bundle: {recommendedKitCapacityKva.toFixed(1)} kVA ·{" "}
                    {recommendedKit.usableBatteryKwh.toFixed(2)} kWh usable
                    battery · {recommendedKit.photovoltaicKw.toFixed(2)} kW PV.
                    <br />
                    Difference:{" "}
                    {formatDifference(
                      recommendedKitCapacityKva - kitRequirements.inverterKva,
                      1,
                    )}{" "}
                    kVA ·{" "}
                    {formatDifference(
                      recommendedKit.usableBatteryKwh -
                        kitRequirements.usableBatteryKwh,
                      2,
                    )}{" "}
                    kWh battery ·{" "}
                    {formatDifference(
                      recommendedKit.photovoltaicKw -
                        kitRequirements.photovoltaicKw,
                      2,
                    )}{" "}
                    kW PV.
                  </p>
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Included equipment
                    </p>
                    <ul className="mt-2 grid gap-2">
                      {recommendedKit.components.map((component) => (
                        <li
                          className="flex items-center justify-between gap-3 text-xs"
                          key={component.productId}
                        >
                          <span className="min-w-0 truncate text-slate-700">
                            {component.quantity} × {component.name}
                            {!component.active ? " · archived" : ""}
                            {component.stockCount < component.quantity
                              ? ` · only ${component.stockCount} in stock`
                              : ""}
                          </span>
                          <span className="shrink-0 text-slate-500">
                            {formatKes(component.unitPriceKes)} each
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {recommendedKitUnavailableComponents.length > 0 ? (
                    <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                      This kit cannot be added until every component is active
                      and available in the required quantity.
                    </p>
                  ) : null}
                  <div className="mt-5 grid gap-2">
                    <Button
                      asChild
                      className="w-full bg-brand text-brand-ink hover:bg-brand-hover"
                    >
                      <Link href={surveyHref}>
                        {requiresQuoteOrStockReview
                          ? "Book Site Survey & Request Custom Quote"
                          : "Book Site Survey with These Specs"}{" "}
                        <ArrowRight aria-hidden="true" className="size-4" />
                      </Link>
                    </Button>
                    <Button asChild className="w-full" variant="outline">
                      <Link href={`/kits/${recommendedKit.slug}`}>
                        View Kit Details
                      </Link>
                    </Button>
                    <Button
                      className="w-full border-brand-border bg-white text-brand-ink hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={!canAddRecommendedKit}
                      onClick={addRecommendedKitToCart}
                      type="button"
                      variant="outline"
                    >
                      <ShoppingCart aria-hidden="true" className="size-4" />
                      {recommendedKitUnavailableComponents.length > 0
                        ? "Kit Components Not In Stock"
                        : "Add Kit to Cart"}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-brand-border bg-white/70 p-4">
                  <p className="text-sm font-semibold text-slate-900">
                    {!hasUsage
                      ? mode === "appliance"
                        ? "Add an appliance with power and operating hours to get a kit match."
                        : "Enter a non-zero monthly bill to get a kit match."
                      : "No active kit fully meets the calculated inverter, PV, battery, and architecture requirements."}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    {kitsWithInactiveComponents > 0
                      ? `${kitsWithInactiveComponents} kit${kitsWithInactiveComponents === 1 ? "" : "s"} with archived components were excluded. `
                      : ""}
                    Browse the catalog or book a site visit to review the
                    required equipment.
                  </p>
                  <Button asChild className="mt-3" size="sm" variant="outline">
                    <Link href="/kits">Browse solar kits</Link>
                  </Button>
                  <Button
                    asChild
                    className="mt-3 w-full bg-brand text-brand-ink hover:bg-brand-hover"
                  >
                    <Link href={surveyHref}>
                      {requiresQuoteOrStockReview
                        ? "Book Site Survey & Request Custom Quote"
                        : "Book Site Survey with These Specs"}{" "}
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      <section
        aria-label="Printable solar system estimate"
        className="print-document-sheet solar-print-sheet relative isolate hidden bg-white text-slate-950 print:block"
      >
        <div
          aria-hidden="true"
          className="print-document-watermark solar-print-watermark pointer-events-none absolute inset-x-0 z-10 flex items-center justify-center gap-5"
        >
          <div className="flex items-center gap-4 whitespace-nowrap text-brand">
            {siteSettings.logoUrl ? (
              <Image
                alt=""
                className="h-auto w-40 max-w-none object-contain"
                height={80}
                src={siteSettings.logoUrl}
                style={{ height: "auto", width: 160 }}
                unoptimized
                width={160}
              />
            ) : null}
            <span className="text-6xl font-black uppercase tracking-[0.2em]">
              {siteSettings.companyName}
            </span>
          </div>
        </div>
        <div className="print-document-content solar-print-content">
        <table className="print-sheet-table relative z-[15] w-full">
          <tbody className="print-sheet-body">
            <tr>
              <td className="pb-2">
                <header className="solar-print-letterhead print-avoid-break rounded-lg border border-slate-300 border-t-4 border-t-brand bg-white">
                  <div className="flex items-center justify-between gap-4 px-2 py-1">
                    <div className="flex min-w-0 items-center gap-3">
                      {siteSettings.logoUrl ? (
                        <Image
                          alt={`${siteSettings.companyName} logo`}
                          className="max-h-10 max-w-28 object-contain"
                          height={56}
                          src={siteSettings.logoUrl}
                          style={{ height: "auto", width: "auto" }}
                          unoptimized
                          width={144}
                        />
                      ) : null}
                      <h1 className="text-lg font-bold tracking-tight">
                        {siteSettings.companyName}
                      </h1>
                    </div>
                    <div className="shrink-0 text-right text-sm leading-5 text-slate-600">
                      <p className="text-lg font-semibold leading-5 text-slate-900">
                        Solar System Estimate
                      </p>
                      <p className="mt-0.5">
                        {new Intl.DateTimeFormat("en-KE", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                          timeZone: "Africa/Nairobi",
                        }).format(new Date())}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 border-t border-slate-200 px-2 py-1 text-[9px] leading-4 text-slate-600">
                    {epraLicenseDetails(siteSettings.epraLicenseNumber) ? (
                      <span>
                        EPRA: {epraLicenseDetails(siteSettings.epraLicenseNumber)}
                      </span>
                    ) : null}
                    {siteSettings.supportPhone ? (
                      <span>Phone: {siteSettings.supportPhone}</span>
                    ) : null}
                    {siteSettings.supportEmail ? (
                      <span>Email: {siteSettings.supportEmail}</span>
                    ) : null}
                    {siteSettings.mpesaPaybillOrTill ? (
                      <span>Payment: {siteSettings.mpesaPaybillOrTill}</span>
                    ) : null}
                  </div>
                </header>
              </td>
            </tr>
            <tr>
              <td className="pb-2">
                <div className="flex items-end justify-between gap-4 border-b border-brand pb-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink">
                      Engineering estimate
                    </p>
                    <h2 className="mt-1 text-lg font-bold">
                      {SYSTEM_ARCHITECTURES.find(
                        (architecture) =>
                          architecture.id === systemArchitecture,
                      )?.label}
                    </h2>
                  </div>
                  <p className="text-right text-xs text-slate-600">
                    {selectedSolarResourceProfile.label}
                  </p>
                </div>
                <section aria-label="System specifications" className="mt-3">
                  <h3 className="mb-2 text-sm font-bold">
                    System specifications
                  </h3>
                  <dl className="grid grid-cols-3 gap-2 text-xs">
                    {[
                      ["Inverter", formatKva(headlineInverterKva)],
                      [
                        "Battery bank",
                        `${recommendation.recommendedBatteryKwh.toFixed(2)} kWh nominal / ${recommendation.usableBatteryKwh.toFixed(2)} kWh usable`,
                      ],
                      [
                        "Solar array",
                        `${recommendation.recommendedSolarArrayKw.toFixed(2)} kW (${recommendation.estimatedPanelCount} × 550 W panels)`,
                      ],
                      [
                        "Daily energy",
                        `${recommendation.dailyEnergyKwh.toFixed(2)} kWh/day`,
                      ],
                      [
                        "Peak surge",
                        `${Math.round(recommendation.peakSurgeWatts).toLocaleString()} W`,
                      ],
                      [
                        "Estimated monthly KPLC savings",
                        formatKes(recommendation.estimatedMonthlySavingsKes),
                      ],
                      [
                        "Nominal DC bus",
                        `${recommendation.systemVoltageV} V DC`,
                      ],
                      [
                        "Peak sun hours",
                        `${recommendation.peakSunHours.toFixed(1)} hours/day`,
                      ],
                      [
                        "Daily KPLC tariff",
                        `${formatKes(tariffKesPerKwh)} / kWh`,
                      ],
                    ].map(([label, value]) => (
                      <div
                        className="print-avoid-break rounded border border-slate-200 bg-white p-1.5"
                        key={label}
                      >
                        <dt className="text-[10px] text-slate-500">{label}</dt>
                        <dd className="mt-1 font-semibold text-slate-900">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
                <section
                  aria-label="Balance of system checklist"
                  className="mt-3 rounded-lg border border-slate-200 bg-brand-soft/60 p-2"
                >
                  <h3 className="text-sm font-bold">
                    BOS &amp; installation checklist
                  </h3>
                  <ul className="mt-2 grid grid-cols-2 gap-x-5 gap-y-1 text-[11px] leading-4">
                    <li>PV string sizing: {recommendation.pvStringSizing}</li>
                    <li>
                      MPPT charge current:{" "}
                      {systemArchitecture === "GRID_TIE_SAVINGS"
                        ? "Confirm against final inverter and string design."
                        : `~${recommendation.requiredMpptChargeCurrentA} A at ${recommendation.systemVoltageV} V DC`}
                    </li>
                    <li>AC/DC surge protection (SPD): Required</li>
                    <li>DC isolator: Required</li>
                    <li>
                      Battery breaker:{" "}
                      {recommendation.batteryBreakerAmps === null
                        ? "Not required for this design"
                        : `~${recommendation.batteryBreakerAmps} A`}
                    </li>
                    <li>
                      Roof area: ~{recommendation.roofAreaM2.toFixed(1)} m²
                    </li>
                  </ul>
                </section>
              </td>
            </tr>
            <tr>
              <td className="pb-2">
                <section aria-label="Itemized equipment and BOS costs">
                  <h3 className="mb-2 text-sm font-bold">Equipment &amp; BOS</h3>
                  <table className="text-xs">
                    <thead>
                      <tr className="border-y border-slate-300 bg-brand-soft text-left">
                        <th className="px-2 py-1 font-semibold">Type</th>
                        <th className="px-2 py-1 font-semibold">
                          Item / SKU
                        </th>
                        <th className="px-2 py-1 text-right font-semibold">
                          Qty
                        </th>
                        <th className="px-2 py-1 text-right font-semibold">
                          Unit price
                        </th>
                        <th className="px-2 py-1 text-right font-semibold">
                          Line total
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {calculatedBom.items.map((item) => (
                        <tr
                          className="border-b border-slate-200"
                          key={item.productId}
                        >
                          <td className="px-2 py-1">
                            {item.section === "BOS" ? "BOS" : "Equipment"}
                          </td>
                          <td className="px-2 py-1">
                            <p className="font-medium">{item.name}</p>
                            <p className="text-slate-500">SKU: {item.sku}</p>
                          </td>
                          <td className="px-2 py-1 text-right">
                            {item.quantity}
                          </td>
                          <td className="px-2 py-1 text-right">
                            {formatKes(item.unitPriceKes)}
                          </td>
                          <td className="px-2 py-1 text-right font-semibold">
                            {formatKes(item.lineTotalKes)}
                          </td>
                        </tr>
                      ))}
                      {calculatedBom.items.length === 0 ? (
                        <tr>
                          <td className="px-2 py-3 text-slate-600" colSpan={5}>
                            No matching active catalog products were found for
                            this design.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                  {calculatedBom.unmatchedItems.length > 0 ? (
                    <div className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-[10px]">
                      <p className="font-bold">Custom quote / special order</p>
                      <ul className="mt-1 list-disc pl-4">
                        {calculatedBom.unmatchedItems.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </section>
              </td>
            </tr>
            <tr>
              <td>
                <section className="solar-print-total print-avoid-break ml-auto w-full max-w-sm space-y-1 border-t-2 border-brand pt-2 text-xs">
                  <div className="flex justify-between gap-4">
                    <span>Equipment subtotal</span>
                    <span>{formatKes(calculatedBom.equipmentSubtotalKes)}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>BOS subtotal</span>
                    <span>{formatKes(calculatedBom.bosSubtotalKes)}</span>
                  </div>
                  <div className="flex justify-between gap-4 border-t border-slate-300 pt-2 text-sm font-bold">
                    <span>Hardware total</span>
                    <span>
                      {formatKes(calculatedBom.estimatedHardwareTotalKes)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 pt-1">
                    <span>Indicative installation (12%–18%)</span>
                    <span className="text-right">
                      {formatKes(
                        calculatedBom.estimatedInstallationRangeKes.minKes,
                      )}
                      {" – "}
                      {formatKes(
                        calculatedBom.estimatedInstallationRangeKes.maxKes,
                      )}
                    </span>
                  </div>
                </section>
              </td>
            </tr>
          </tbody>
        </table>
        </div>
        <div className="print-document-footer solar-print-footer text-[10px] leading-4 text-slate-600">
          <div className="print-document-footer-content solar-print-footer-content">
            This is an estimate, not a confirmed quotation. Final equipment,
            installation scope, and price depend on a site survey and stock
            availability when you order.
          </div>
        </div>
      </section>

      <p className="mx-auto mt-8 max-w-5xl rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs leading-6 text-slate-600">
        Planning estimate at KES {tariffKesPerKwh.toFixed(2)}/kWh, using{" "}
        {selectedSolarResourceProfile.peakSunHours} peak sun hours/day and{" "}
        {recommendation.dailyEnergyKwh.toFixed(2)} kWh/day estimated use. Final
        equipment sizes and quote are confirmed after a site visit.
      </p>
    </main>
  );
}
