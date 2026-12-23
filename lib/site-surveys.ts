import { KENYA_COUNTIES } from "./kenya-counties";

export { KENYA_COUNTIES } from "./kenya-counties";

export const SITE_SURVEY_PROPERTY_TYPES = [
  "RESIDENTIAL",
  "COMMERCIAL",
  "AGRICULTURAL_BOREHOLE",
] as const;

export const SITE_SURVEY_PROPERTY_LABELS: Record<
  (typeof SITE_SURVEY_PROPERTY_TYPES)[number],
  string
> = {
  RESIDENTIAL: "Residential",
  COMMERCIAL: "Commercial",
  AGRICULTURAL_BOREHOLE: "Agricultural / Borehole",
};

export const SITE_SURVEY_ROOF_TYPES = [
  "IRON_SHEETS",
  "CLAY_CONCRETE_TILES",
  "FLAT_CONCRETE_SLAB",
  "GROUND_MOUNT",
] as const;

export const SITE_SURVEY_ROOF_LABELS: Record<
  (typeof SITE_SURVEY_ROOF_TYPES)[number],
  string
> = {
  IRON_SHEETS: "Iron sheets / Mabati",
  CLAY_CONCRETE_TILES: "Clay or concrete tiles",
  FLAT_CONCRETE_SLAB: "Flat concrete slab",
  GROUND_MOUNT: "Ground mount",
};

export const KENYA_COORDINATE_BOUNDS = {
  minLatitude: -4.72,
  maxLatitude: 5.1,
  minLongitude: 33.8,
  maxLongitude: 42,
} as const;

export const COORDINATE_SOURCES = [
  "GPS_DEVICE",
  "MAP_PIN_SELECTED",
  "UNVERIFIED",
] as const;

export type SurveyCoordinateSource = (typeof COORDINATE_SOURCES)[number];

export const KENYA_INITIAL_MAP_CENTER: [number, number] = [0.0236, 37.9062];

// Approximate viewport centers only; never use them as a booking coordinate.
export const COUNTY_MAP_CENTERS: Record<
  (typeof KENYA_COUNTIES)[number],
  [number, number]
> = {
  Baringo: [0.47, 35.97],
  Bomet: [-0.78, 35.34],
  Bungoma: [0.56, 34.56],
  Busia: [0.46, 34.11],
  "Elgeyo-Marakwet": [0.78, 35.49],
  Embu: [-0.54, 37.46],
  Garissa: [-0.45, 39.64],
  "Homa Bay": [-0.53, 34.45],
  Isiolo: [0.35, 37.58],
  Kajiado: [-2.1, 36.78],
  Kakamega: [0.28, 34.75],
  Kericho: [-0.37, 35.28],
  Kiambu: [-1.17, 36.83],
  Kilifi: [-3.22, 40.12],
  Kirinyaga: [-0.5, 37.28],
  Kisii: [-0.68, 34.77],
  Kisumu: [-0.1, 34.76],
  Kitui: [-1.37, 38.01],
  Kwale: [-4.17, 39.45],
  Laikipia: [0.23, 36.05],
  Lamu: [-2.27, 40.9],
  Machakos: [-1.52, 37.26],
  Makueni: [-2.27, 37.83],
  Mandera: [3.94, 41.86],
  Marsabit: [2.33, 37.99],
  Meru: [0.05, 37.65],
  Migori: [-1.06, 34.47],
  Mombasa: [-4.04, 39.67],
  "Murang'a": [-0.72, 37.15],
  "Nairobi City": [-1.2864, 36.8172],
  Nakuru: [-0.3, 36.08],
  Nandi: [0.18, 35.13],
  Narok: [-1.08, 35.87],
  Nyamira: [-0.56, 34.94],
  Nyandarua: [-0.18, 36.52],
  Nyeri: [-0.42, 36.95],
  Samburu: [1.22, 36.82],
  Siaya: [0.06, 34.29],
  "Taita-Taveta": [-3.32, 38.48],
  "Tana River": [-1.52, 39.62],
  "Tharaka-Nithi": [-0.3, 37.8],
  "Trans Nzoia": [1.02, 34.95],
  Turkana: [3.1, 35.6],
  "Uasin Gishu": [0.52, 35.27],
  Vihiga: [0.08, 34.72],
  Wajir: [1.75, 40.06],
  "West Pokot": [1.62, 35.35],
};

export function getKenyanDateString(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value;
  const year = value("year");
  const month = value("month");
  const day = value("day");
  if (!year || !month || !day) {
    throw new Error("Unable to determine the current date in Kenya.");
  }
  return `${year}-${month}-${day}`;
}
