import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { Prisma, PrismaClient, UserRole } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

if (
  process.env.NODE_ENV === "production" &&
  process.env.ALLOW_PRODUCTION_SEED !== "true"
) {
  throw new Error(
    "Database seeding is disabled in production. Set ALLOW_PRODUCTION_SEED=true to override.",
  );
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must be set before seeding.");
}

const prisma = new PrismaClient({
  adapter: new PrismaMariaDb(databaseUrl),
});

const users = [
  {
    name: "Amina Njeri",
    email: "amina.superadmin@example.test",
    phone: "254711000001",
    role: UserRole.SUPER_ADMIN,
  },
  {
    name: "Brian Otieno",
    email: "brian.operations@example.test",
    phone: "254711000002",
    role: UserRole.OPERATIONS_MANAGER,
  },
  {
    name: "Wanjiku Kamau",
    email: "wanjiku.sales@example.test",
    phone: "254711000003",
    role: UserRole.SALES_AGENT,
  },
  {
    name: "Kevin Mwangi",
    email: "kevin.technician@example.test",
    phone: "254722000004",
    role: UserRole.TECHNICIAN,
  },
  {
    name: "Grace Achieng",
    email: "grace.customer@example.test",
    phone: "254711000000",
    role: UserRole.CUSTOMER,
  },
];

const products = [
  {
    name: "550W Monocrystalline Solar Panel",
    slug: "550w-mono-solar-panel",
    sku: "PV-MONO-550",
    category: "Solar Panels",
    description: "High-efficiency 550W monocrystalline panel for residential and commercial systems.",
    specifications: {
      ratedPowerW: 550,
      cellType: "Monocrystalline",
      maximumPowerVoltageV: 41.96,
      maximumPowerCurrentA: 13.11,
      openCircuitVoltageV: 49.9,
      shortCircuitCurrentA: 13.98,
      moduleEfficiencyPercent: 21.3,
    },
    price: "18500.00",
    stockCount: 48,
  },
  {
    name: "200Ah 12V Deep-Cycle Battery",
    slug: "200ah-12v-deep-cycle-battery",
    sku: "BAT-200-12",
    category: "Batteries",
    description: "Durable 12V deep-cycle battery designed for dependable solar energy storage.",
    specifications: {
      nominalVoltageV: 12,
      capacityAh: 200,
      chemistry: "Deep-cycle lead-acid",
      recommendedDepthOfDischargePercent: 50,
      cycleLifeAtRecommendedDischarge: 1200,
    },
    price: "38500.00",
    stockCount: 24,
  },
  {
    name: "3kVA (3kW) 48V Hybrid Solar Inverter",
    slug: "3kva-3kw-48v-hybrid-solar-inverter",
    sku: "INV-HYB-3K-48V",
    category: "Inverters",
    description: "48V single-phase hybrid inverter sized for compact solar and LiFePO₄ backup systems.",
    specifications: {
      ratedPowerKw: 3,
      ratedPowerKva: 3,
      phase: "Single phase",
      nominalAcVoltageV: 230,
      nominalBatteryVoltageV: 48,
      supportedBatteryVoltagesV: [48],
      mpptTrackers: 2,
      maximumPvInputVoltageV: 500,
    },
    price: "68000.00",
    stockCount: 14,
  },
  {
    name: "5kW Hybrid Solar Inverter",
    slug: "5kw-hybrid-solar-inverter",
    sku: "INV-HYB-5K",
    category: "Inverters",
    description: "Single-phase hybrid inverter with solar, battery, and grid operation.",
    specifications: {
      ratedPowerKw: 5,
      ratedPowerKva: 5,
      phase: "Single phase",
      nominalAcVoltageV: 230,
      nominalBatteryVoltageV: 48,
      supportedBatteryVoltagesV: [48],
      mpptTrackers: 2,
      maximumPvInputVoltageV: 500,
    },
    price: "112000.00",
    stockCount: 12,
  },
  {
    name: "1.5kVA Pure Sine Wave Hybrid Inverter",
    slug: "1-5kva-pure-sine-hybrid-inverter",
    sku: "INV-HYB-1K5",
    category: "Inverters",
    description: "Compact pure sine wave hybrid inverter with integrated solar charging for essential home backup.",
    specifications: {
      ratedPowerKw: 1.5,
      ratedPowerKva: 1.5,
      phase: "Single phase",
      nominalAcVoltageV: 230,
      nominalBatteryVoltageV: 12,
      supportedBatteryVoltagesV: [12, 24],
      mpptTrackers: 1,
      maximumPvInputVoltageV: 150,
    },
    price: "34000.00",
    stockCount: 10,
  },
  {
    name: "8kW Hybrid Solar Inverter (48V)",
    slug: "8kw-hybrid-solar-inverter-48v",
    sku: "INV-HYB-8K-48",
    category: "Inverters",
    description: "Single-phase 48V hybrid inverter for larger residential, estate, and commercial solar systems.",
    specifications: {
      ratedPowerKw: 8,
      ratedPowerKva: 8,
      phase: "Single phase",
      nominalAcVoltageV: 230,
      nominalBatteryVoltageV: 48,
      supportedBatteryVoltagesV: [48],
      mpptTrackers: 2,
      maximumPvInputVoltageV: 500,
    },
    price: "168000.00",
    stockCount: 8,
  },
  {
    name: "5.12kWh 51.2V LiFePO₄ Wall Battery",
    slug: "5-12kwh-51-2v-lifepo4-wall-battery",
    sku: "BAT-LFP-5120-51",
    category: "Batteries",
    description: "51.2V 100Ah lithium iron phosphate wall battery with an 80% recommended usable depth of discharge.",
    specifications: {
      nominalVoltageV: 51.2,
      capacityAh: 100,
      ratedCapacityKwh: 5.12,
      chemistry: "LiFePO4",
      recommendedDepthOfDischargePercent: 80,
      cycleLifeAtRecommendedDischarge: 6000,
    },
    price: "145000.00",
    stockCount: 14,
  },
  {
    name: "AC/DC Protection & Combiner Box (SPD + Breakers)",
    slug: "ac-dc-protection-combiner-box",
    sku: "PROT-ACDC-COMB",
    category: "Protection",
    description: "Solar AC/DC combiner and protection enclosure with surge protection devices and isolating breakers.",
    specifications: {
      acSurgeProtection: true,
      dcSurgeProtection: true,
      dcIsolatorIncluded: true,
      batteryBreakerIncluded: true,
      maximumPvVoltageV: 600,
    },
    price: "14500.00",
    stockCount: 24,
  },
  {
    name: "60A MPPT Solar Charge Controller",
    slug: "60a-mppt-charge-controller",
    sku: "CTRL-MPPT-60",
    category: "Charge Controllers",
    description: "MPPT charge controller for efficient charging in medium-sized solar installations.",
    specifications: {
      ratedChargeCurrentA: 60,
      maximumPvInputVoltageV: 150,
      nominalBatteryVoltageV: "12/24/48",
      maximumConversionEfficiencyPercent: 98,
    },
    price: "24500.00",
    stockCount: 18,
  },
  {
    name: "6mm² Solar Cable (100m)",
    slug: "6mm-solar-cable-100m",
    sku: "CAB-SOLAR-6-100",
    category: "Cables",
    description: "UV-resistant 6mm² solar cable suitable for rooftop PV connections.",
    specifications: {
      conductorCrossSectionMm2: 6,
      lengthM: 100,
      conductor: "Tinned copper",
      insulation: "UV-resistant XLPE",
      ratedVoltageV: 1500,
    },
    price: "15500.00",
    stockCount: 30,
  },
  {
    name: "MC4 Connector Pair",
    slug: "mc4-connector-pair",
    sku: "CON-MC4-PAIR",
    category: "Accessories",
    description: "Weather-resistant male and female MC4 connectors for solar panel wiring.",
    specifications: {
      includedPieces: 2,
      ratedCurrentA: 30,
      ratedVoltageV: 1000,
      ingressProtection: "IP67",
      operatingTemperatureC: "-40 to 85",
    },
    price: "650.00",
    stockCount: 120,
  },
  {
    name: "5kVA Automatic Voltage Protector",
    slug: "5kva-voltage-protector",
    sku: "PROT-AVS-5K",
    category: "Protection",
    description: "Automatic voltage protector for safeguarding household electrical equipment.",
    specifications: {
      ratedCapacityKva: 5,
      inputVoltageRangeV: "140-260",
      nominalVoltageV: 230,
      restartDelaySeconds: 180,
    },
    price: "9800.00",
    stockCount: 16,
  },
  {
    name: "Roof Mounting Rail Set (4 Panels)",
    slug: "roof-mounting-rail-set-4",
    sku: "MNT-RAIL-4",
    category: "Mounting",
    description: "Aluminium rail and clamp set for securely mounting four solar panels.",
    specifications: {
      panelCapacity: 4,
      material: "Anodized aluminium",
      compatibleRoofTypes: "Tile and corrugated iron",
      includedRails: 2,
    },
    price: "12800.00",
    stockCount: 20,
  },
];

const solarKits: {
  name: string;
  slug: string;
  description: string;
  price: string;
  items: [string, number][];
}[] = [
  {
    name: "Essential Home Backup Kit (1.5kVA)",
    slug: "essential-home-backup-kit",
    description: "A complete 1.5kVA entry-level hybrid backup bundle with a budget lead-acid battery, rooftop hardware, and AC/DC protection.",
    price: "112000.00",
    items: [
      ["550w-mono-solar-panel", 1],
      ["1-5kva-pure-sine-hybrid-inverter", 1],
      ["200ah-12v-deep-cycle-battery", 1],
      ["roof-mounting-rail-set-4", 1],
      ["ac-dc-protection-combiner-box", 1],
      ["mc4-connector-pair", 1],
    ],
  },
  {
    name: "Family Solar Power Kit (5kVA Hybrid)",
    slug: "family-solar-power-kit",
    description: "A 2.20kW PV and 5kVA hybrid family system with 5.12kWh LiFePO₄ storage and complete AC/DC protection.",
    price: "349000.00",
    items: [
      ["550w-mono-solar-panel", 4],
      ["5kw-hybrid-solar-inverter", 1],
      ["5-12kwh-51-2v-lifepo4-wall-battery", 1],
      ["roof-mounting-rail-set-4", 1],
      ["6mm-solar-cable-100m", 1],
      ["ac-dc-protection-combiner-box", 1],
      ["mc4-connector-pair", 2],
    ],
  },
  {
    name: "Small Business & Home Plus Kit (5kVA / 10.24kWh LiFePO₄)",
    slug: "small-business-solar-kit",
    description: "A 3.30kW PV and 5kVA hybrid system with 10.24kWh LiFePO₄ storage for larger homes and small businesses.",
    price: "529000.00",
    items: [
      ["550w-mono-solar-panel", 6],
      ["5kw-hybrid-solar-inverter", 1],
      ["5-12kwh-51-2v-lifepo4-wall-battery", 2],
      ["roof-mounting-rail-set-4", 2],
      ["6mm-solar-cable-100m", 2],
      ["ac-dc-protection-combiner-box", 1],
      ["mc4-connector-pair", 4],
    ],
  },
  {
    name: "Executive Estate & Commercial Kit (8kVA / 10.24kWh LiFePO₄)",
    slug: "executive-estate-commercial-kit",
    description: "A 5.50kW PV and 8kVA 48V hybrid system with 10.24kWh LiFePO₄ storage, mounting hardware, and full AC/DC protection.",
    price: "665000.00",
    items: [
      ["550w-mono-solar-panel", 10],
      ["8kw-hybrid-solar-inverter-48v", 1],
      ["5-12kwh-51-2v-lifepo4-wall-battery", 2],
      ["roof-mounting-rail-set-4", 3],
      ["6mm-solar-cable-100m", 2],
      ["ac-dc-protection-combiner-box", 1],
      ["mc4-connector-pair", 6],
    ],
  },
];

const caseStudies = [
  {
    title: "Reliable Backup for a Nairobi Family Home",
    slug: "nairobi-family-home-backup",
    location: "Kilimani, Nairobi",
    description: "A rooftop solar and battery installation now powers lighting, refrigeration, and home connectivity through grid interruptions.",
    problem: "Frequent grid interruptions disrupted evening lighting, refrigeration, and home internet. The household wanted backup for essential circuits without relying on a generator.",
    solution: "A hybrid rooftop system combines daytime solar generation with battery storage for essential loads. Final circuit use is managed to match the household's backup priorities.",
    installedEquipment: [
      { name: "550W monocrystalline solar panels", quantity: 6, capacity: "3.30 kWp" },
      { name: "Hybrid inverter", quantity: 1, capacity: "3.30 kVA" },
      { name: "Deep-cycle battery bank", quantity: 2, capacity: "4.80 kWh nominal" },
      { name: "PV protection and mounting hardware", quantity: 1, capacity: "Roof-mounted" },
    ],
    performanceMetrics: {
      estimatedMonthlyGenerationKwh: 396,
      estimatedAnnualCo2ReductionKg: 260,
      estimatedSelfConsumptionPercent: 75,
      estimateBasis: "Illustrative estimate based on system size and typical site conditions; not a measured result.",
    },
    systemSizeKw: "3.30",
    systemSizeKva: "3.30",
    estimatedMonthlyKplcSavingsKsh: "18500.00",
    completedAt: new Date("2025-03-14T00:00:00.000Z"),
  },
  {
    title: "Solar Power for a Machakos Community Clinic",
    slug: "machakos-community-clinic",
    location: "Machakos County",
    description: "A hybrid solar system provides dependable daytime power and overnight battery backup for essential clinic equipment.",
    problem: "Unplanned outages put lighting, communications, and selected clinic equipment at risk and increased dependence on grid electricity.",
    solution: "A hybrid PV and storage system supports prioritized clinic circuits, with the final backup schedule set around the facility's operating requirements.",
    installedEquipment: [
      { name: "550W monocrystalline solar panels", quantity: 10, capacity: "5.50 kWp" },
      { name: "Hybrid inverter", quantity: 1, capacity: "5.00 kVA" },
      { name: "Deep-cycle battery bank", quantity: 4, capacity: "9.60 kWh nominal" },
      { name: "PV protection and mounting hardware", quantity: 1, capacity: "Rooftop installation" },
    ],
    performanceMetrics: {
      estimatedMonthlyGenerationKwh: 660,
      estimatedAnnualCo2ReductionKg: 432,
      estimatedSelfConsumptionPercent: 82,
      estimateBasis: "Illustrative estimate based on system size and typical site conditions; not a measured result.",
    },
    systemSizeKw: "5.50",
    systemSizeKva: "5.00",
    estimatedMonthlyKplcSavingsKsh: "32000.00",
    completedAt: new Date("2025-06-22T00:00:00.000Z"),
  },
  {
    title: "Lower Energy Costs for a Nakuru Retail Shop",
    slug: "nakuru-retail-shop",
    location: "Nakuru",
    description: "A grid-connected rooftop installation helps a neighbourhood retailer reduce grid consumption while maintaining business continuity.",
    problem: "The shop used daytime grid power for lighting, refrigeration, and point-of-sale equipment, making operating costs sensitive to electricity use.",
    solution: "A grid-connected rooftop PV system offsets part of the store's daytime demand. Equipment and operating schedules were planned around the site's load profile.",
    installedEquipment: [
      { name: "550W monocrystalline solar panels", quantity: 8, capacity: "4.40 kWp" },
      { name: "Grid-hybrid inverter", quantity: 1, capacity: "5.00 kVA" },
      { name: "Voltage protection and isolators", quantity: 1, capacity: "AC and DC protection" },
      { name: "PV mounting and cable set", quantity: 1, capacity: "Rooftop installation" },
    ],
    performanceMetrics: {
      estimatedMonthlyGenerationKwh: 528,
      estimatedAnnualCo2ReductionKg: 346,
      estimatedSelfConsumptionPercent: 88,
      estimateBasis: "Illustrative estimate based on system size and typical site conditions; not a measured result.",
    },
    systemSizeKw: "4.40",
    systemSizeKva: "5.00",
    estimatedMonthlyKplcSavingsKsh: "27000.00",
    completedAt: new Date("2025-09-05T00:00:00.000Z"),
  },
];

const blogPosts = [
  {
    title: "Plan battery storage around evening loads",
    slug: "plan-battery-storage-around-evening-loads",
    category: "Battery planning",
    excerpt:
      "A practical way to estimate overnight storage needs before choosing a battery bank for a Kenyan home or small business.",
    content: `Start with the appliances that must stay on after sunset. List each load, its wattage and the hours it will run. A 100W load running for 8 hours uses about 0.8kWh before inverter and wiring losses. Add the loads together rather than sizing a battery from the inverter rating alone.

Battery nameplate capacity is not the same as usable energy. Apply the usable depth of discharge specified by the manufacturer, then allow for conversion losses and any reserve you want to keep. For example, a battery with 5kWh nominal capacity may provide less than 5kWh to AC loads, depending on its chemistry, settings and system efficiency.

Check both energy and power. The battery must store enough kWh for the planned period, and its discharge rating must support the appliances that may operate at the same time. Refrigerators, pumps and other motors can have starting surges that need to be considered alongside the inverter.

These are planning estimates, not a final design. A site assessment should confirm the load profile, battery compatibility, cable protection and how the backup circuits will be wired.`,
    isPublished: true,
    publishedAt: new Date("2026-10-12T09:00:00.000Z"),
  },
  {
    title: "Solar water pumping starts with daily water demand",
    slug: "solar-water-pumping-daily-water-demand",
    category: "Agriculture",
    excerpt:
      "For boreholes and farms, water volume and total pumping head are better starting points than motor watts alone.",
    content: `Estimate how much water is needed each day and when it is needed. A household tank, livestock troughs and irrigation blocks can have different daily patterns, so note each use and the storage already available on site.

The pump must lift water through the total dynamic head, which includes the pumping water level, elevation to the delivery point and losses through pipes and fittings. Ask for the pump curve and confirm the borehole's sustainable yield. A motor's electrical rating by itself does not show how much water it will deliver at the required head.

Solar pumping designs also account for start-up current, controller or variable-frequency drive compatibility, cable length and the hours of useful sunlight. A storage tank can shift water use away from the strongest sun, while a battery-based system adds another set of sizing and maintenance decisions.

Have the pump, controller, PV array, protection and water storage checked together by a qualified installer. Do not use a solar estimate as a substitute for a borehole yield test or pump manufacturer's operating limits.`,
    isPublished: true,
    publishedAt: new Date("2026-09-18T09:00:00.000Z"),
  },
  {
    title: "Keep rooftop solar productive through dusty months",
    slug: "rooftop-solar-maintenance-dusty-months",
    category: "Maintenance",
    excerpt:
      "Simple inspection habits can help spot heavy soiling or visible damage without putting anyone on an unsafe roof.",
    content: `Dust and bird droppings can reduce the light reaching a panel, particularly after a long dry spell. Check the system's generation readings against its usual pattern and look for obvious, persistent shading or soiling from a safe position on the ground.

Follow the panel maker's cleaning instructions. If cleaning is needed, use safe access and suitable water and tools; avoid abrasive materials, harsh chemicals and spraying cold water onto very hot modules. Do not climb onto a roof or handle electrical equipment unless you are trained and equipped to do so.

During a visual check, note loose-looking cables, damaged conduit, unusual inverter alerts or changes in system output. Leave electrical troubleshooting and roof work to a qualified technician. Keep a record of service visits and any work performed.

The right maintenance interval depends on local dust, roof access, rainfall and the equipment warranty. Check the equipment manuals and ask the installer to include inspection and cleaning guidance in the handover.`,
    isPublished: true,
    publishedAt: new Date("2026-08-25T09:00:00.000Z"),
  },
];

const siteSettings = {
  id: "default",
  companyName: "Olivian Group",
  tagline: "Powering homes and businesses across Kenya.",
  logoSubtext: "Solar, storage & installation",
  logoUrl: null,
  brandColorHex: "#38b6ff",
  announcementEnabled: true,
  announcementText:
    "Book a solar site assessment across Nairobi and Central Kenya.",
  announcementCtaLabel: "Book a site survey",
  announcementCtaHref: "/book-survey",
  salesPhone: "",
  supportPhone: "",
  whatsappNumber: "",
  supportEmail: "info@olivian.co.ke",
  headOfficeAddress: "",
  operatingHours: "Mon–Sat 8:00 AM – 6:00 PM",
  mpesaPaybillOrTill: "",
  mpesaPaymentInstructions: "",
  cashPaymentInstructions: "",
  epraLicenseNumber: "",
  companyKraPin: null,
  warrantyHighlightText:
    "Manufacturer warranty terms vary by product; confirm coverage in your quotation.",
  serviceCountiesJson: JSON.stringify([
    "Nairobi",
    "Kiambu",
    "Murang'a",
    "Kirinyaga",
    "Nyeri",
    "Nakuru",
  ]),
  socialLinksJson: JSON.stringify([]),
};

async function seed() {
  const seedPassword = process.env.SEED_USER_PASSWORD;

  if (!seedPassword) {
    throw new Error("SEED_USER_PASSWORD must be set before seeding.");
  }

  await prisma.siteSettings.upsert({
    where: { id: "default" },
    update: siteSettings,
    create: siteSettings,
  });

  for (const user of users) {
    const savedUser = await prisma.user.upsert({
      where: { email: user.email },
      update: {
        name: user.name,
        phone: user.phone,
        role: user.role,
        isActive: true,
      },
      create: {
        ...user,
        isActive: true,
        emailVerified: true,
      },
    });
    const passwordHash = await hashPassword(seedPassword);

    await prisma.account.upsert({
      where: {
        providerId_accountId: {
          providerId: "credential",
          accountId: savedUser.id,
        },
      },
      update: {
        password: passwordHash,
      },
      create: {
        accountId: savedUser.id,
        providerId: "credential",
        userId: savedUser.id,
        password: passwordHash,
      },
    });
  }

  const blogAuthor = await prisma.user.findUniqueOrThrow({
    where: { email: "amina.superadmin@example.test" },
    select: { id: true },
  });
  for (const blogPost of blogPosts) {
    await prisma.blogPost.upsert({
      where: { slug: blogPost.slug },
      update: {
        ...blogPost,
        authorId: blogAuthor.id,
        coverImageUrl: null,
        deletedAt: null,
      },
      create: {
        ...blogPost,
        authorId: blogAuthor.id,
        coverImageUrl: null,
      },
    });
  }

  for (const product of products) {
    await prisma.product.upsert({
      where: { slug: product.slug },
      update: product,
      create: product,
    });
  }

  for (const kit of solarKits) {
    const { items, ...kitData } = kit;
    const savedKit = await prisma.solarKit.upsert({
      where: { slug: kit.slug },
      update: kitData,
      create: kitData,
    });

    await prisma.solarKitItem.deleteMany({
      where: { kitId: savedKit.id },
    });

    for (const [productSlug, quantity] of items) {
      const product = await prisma.product.findUniqueOrThrow({
        where: { slug: productSlug },
        select: { id: true },
      });

      await prisma.solarKitItem.create({
        data: {
          kitId: savedKit.id,
          productId: product.id,
          quantity,
        },
      });
    }
  }

  const grace = await prisma.user.findUniqueOrThrow({
    where: { email: "grace.customer@example.test" },
    select: { id: true },
  });
  const solarPanel = await prisma.product.findUniqueOrThrow({
    where: { slug: "550w-mono-solar-panel" },
    select: { id: true, price: true },
  });
  const familyKit = await prisma.solarKit.findUniqueOrThrow({
    where: { slug: "family-solar-power-kit" },
    include: { items: { select: { productId: true, quantity: true } } },
  });

  await prisma.$transaction(async (tx) => {
    const paidOrder = await tx.order.upsert({
      where: { orderNumber: "TOG-SEED-PAID-001" },
      update: {
        customerId: grace.id,
        customerName: "Grace Achieng",
        customerEmail: "grace.customer@example.test",
        customerPhone: "254711000000",
        deliveryAddress: "Sample address for local checkout testing, Nairobi",
        deliveryCounty: "Nairobi",
        status: "PAID",
        paymentMethod: "MPESA",
        total: solarPanel.price.mul(2),
        mpesaCheckoutRequestId: "ws_CO_SEED_PAID_ORDER_001",
        mpesaReceiptNumber: "NQ71GRA3CE1",
        cashReceiptReference: null,
        checkoutTokenHash: null,
        deletedAt: null,
      },
      create: {
        orderNumber: "TOG-SEED-PAID-001",
        customerId: grace.id,
        customerName: "Grace Achieng",
        customerEmail: "grace.customer@example.test",
        customerPhone: "254711000000",
        deliveryAddress: "Sample address for local checkout testing, Nairobi",
        deliveryCounty: "Nairobi",
        status: "PAID",
        paymentMethod: "MPESA",
        total: solarPanel.price.mul(2),
        mpesaCheckoutRequestId: "ws_CO_SEED_PAID_ORDER_001",
        mpesaReceiptNumber: "NQ71GRA3CE1",
      },
      select: { id: true },
    });
    await tx.orderItem.deleteMany({ where: { orderId: paidOrder.id } });
    await tx.orderItem.create({
      data: {
        orderId: paidOrder.id,
        itemType: "PRODUCT",
        productId: solarPanel.id,
        quantity: 2,
        unitPrice: solarPanel.price,
      },
    });

    const cashOrder = await tx.order.upsert({
      where: { orderNumber: "TOG-SEED-CASH-001" },
      update: {
        customerId: grace.id,
        customerName: "Grace Achieng",
        customerEmail: "grace.customer@example.test",
        customerPhone: "254711000000",
        deliveryAddress: "Sample delivery address for local testing, Murang'a",
        deliveryCounty: "Murang'a",
        status: "PENDING_CASH",
        paymentMethod: "CASH",
        total: familyKit.price,
        mpesaCheckoutRequestId: null,
        mpesaReceiptNumber: null,
        cashReceiptReference: null,
        checkoutTokenHash: null,
        deletedAt: null,
      },
      create: {
        orderNumber: "TOG-SEED-CASH-001",
        customerId: grace.id,
        customerName: "Grace Achieng",
        customerEmail: "grace.customer@example.test",
        customerPhone: "254711000000",
        deliveryAddress: "Sample delivery address for local testing, Murang'a",
        deliveryCounty: "Murang'a",
        status: "PENDING_CASH",
        paymentMethod: "CASH",
        total: familyKit.price,
      },
      select: { id: true },
    });
    await tx.orderItem.deleteMany({ where: { orderId: cashOrder.id } });
    await tx.orderItem.create({
      data: {
        orderId: cashOrder.id,
        itemType: "KIT",
        kitId: familyKit.id,
        includedProductItemsJson: JSON.stringify(familyKit.items),
        quantity: 1,
        unitPrice: familyKit.price,
      },
    });
  });

  const kevin = await prisma.user.findUniqueOrThrow({
    where: { email: "kevin.technician@example.test" },
    select: { id: true },
  });
  const sampleSurveys = [
    {
      bookingReference: "SUR-SEED-KIRIGATU-001",
      customerId: grace.id,
      assignedTechnicianId: null,
      customerName: "Grace Achieng",
      customerEmail: "grace.customer@example.test",
      customerPhone: "254711000000",
      county: "Kirinyaga",
      townOrEstate: "Kerugoya",
      propertyAddress: "Sample private site address, Kerugoya",
      propertyType: "RESIDENTIAL" as const,
      roofType: "IRON_SHEETS" as const,
      monthlyBillKes: new Prisma.Decimal("8500.00"),
      preferredDate: new Date("2026-12-03T00:00:00.000Z"),
      recommendedInverterKva: new Prisma.Decimal("5.00"),
      recommendedBatteryKwh: new Prisma.Decimal("10.24"),
      recommendedSolarKw: new Prisma.Decimal("4.40"),
      preferredKitSlug: "family-solar-power-kit",
      notes: "Sample unassigned request for local dispatch testing.",
      latitude: null,
      longitude: null,
      coordinateSource: "UNVERIFIED" as const,
      gpsAccuracyMeters: null,
      status: "REQUESTED" as const,
    },
    {
      bookingReference: "SUR-SEED-MURANGA-001",
      customerId: grace.id,
      assignedTechnicianId: kevin.id,
      customerName: "Grace Achieng",
      customerEmail: "grace.customer@example.test",
      customerPhone: "254711000000",
      county: "Murang'a",
      townOrEstate: "Murang'a Town",
      propertyAddress: "Sample private site address, Murang'a Town",
      propertyType: "RESIDENTIAL" as const,
      roofType: "CLAY_CONCRETE_TILES" as const,
      monthlyBillKes: new Prisma.Decimal("11200.00"),
      preferredDate: new Date("2026-12-10T00:00:00.000Z"),
      recommendedInverterKva: new Prisma.Decimal("5.00"),
      recommendedBatteryKwh: new Prisma.Decimal("10.24"),
      recommendedSolarKw: new Prisma.Decimal("5.50"),
      preferredKitSlug: "family-solar-power-kit",
      notes: "Sample assigned GPS booking for local field dispatch testing.",
      latitude: new Prisma.Decimal("-0.7210"),
      longitude: new Prisma.Decimal("37.1526"),
      coordinateSource: "GPS_DEVICE" as const,
      gpsAccuracyMeters: 8,
      status: "SCHEDULED" as const,
    },
  ];

  for (const survey of sampleSurveys) {
    await prisma.siteSurveyBooking.upsert({
      where: { bookingReference: survey.bookingReference },
      update: survey,
      create: survey,
    });
  }

  for (const caseStudy of caseStudies) {
    await prisma.installationCaseStudy.upsert({
      where: { slug: caseStudy.slug },
      update: caseStudy,
      create: caseStudy,
    });
  }

  console.log("Seeded role accounts:");
  for (const user of users) {
    console.log(user.email);
  }
}

seed()
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
