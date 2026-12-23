import { z } from "zod";

export const EQUIPMENT_SERIAL_TYPES = [
  "INVERTER",
  "BATTERY",
  "SOLAR_PANEL",
] as const;

export const COMMISSIONING_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMMISSIONED",
  "HANDED_OVER",
] as const;

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

function serialsFromLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((serial) => serial.trim())
    .filter(Boolean);
}

const dateInputSchema = z
  .string()
  .refine(
    (value) => value === "" || isValidDateOnly(value),
    "Enter a valid calendar date.",
  );

export const installationRecordInputSchema = z
  .object({
    commissioningStatus: z.enum(COMMISSIONING_STATUSES),
    commissionedAt: dateInputSchema,
    handedOverAt: dateInputSchema,
    warrantyStartAt: dateInputSchema,
    warrantyEndAt: dateInputSchema,
    warrantyNotes: z.string().trim().max(3000),
    handoverNotes: z.string().trim().max(3000),
    inverterSerials: z.string().max(20_000),
    batterySerials: z.string().max(20_000),
    panelSerials: z.string().max(20_000),
  })
  .superRefine((value, context) => {
    if (
      ["COMMISSIONED", "HANDED_OVER"].includes(value.commissioningStatus) &&
      !value.commissionedAt
    ) {
      context.addIssue({
        code: "custom",
        message: "Add the commissioning date for this status.",
        path: ["commissionedAt"],
      });
    }
    if (
      value.commissioningStatus === "HANDED_OVER" &&
      !value.handedOverAt
    ) {
      context.addIssue({
        code: "custom",
        message: "Add the customer handover date.",
        path: ["handedOverAt"],
      });
    }
    if (value.warrantyEndAt && !value.warrantyStartAt) {
      context.addIssue({
        code: "custom",
        message: "Add a warranty start date when an end date is provided.",
        path: ["warrantyStartAt"],
      });
    }
    if (
      value.warrantyStartAt &&
      value.warrantyEndAt &&
      value.warrantyEndAt < value.warrantyStartAt
    ) {
      context.addIssue({
        code: "custom",
        message: "Warranty end date cannot be before its start date.",
        path: ["warrantyEndAt"],
      });
    }

    const serialGroups = [
      serialsFromLines(value.inverterSerials),
      serialsFromLines(value.batterySerials),
      serialsFromLines(value.panelSerials),
    ];
    const allSerials = serialGroups.flat();
    if (allSerials.length > 100) {
      context.addIssue({
        code: "custom",
        message: "Record no more than 100 equipment serial numbers per order.",
        path: ["inverterSerials"],
      });
    }
    if (allSerials.some((serial) => serial.length > 191)) {
      context.addIssue({
        code: "custom",
        message: "Each equipment serial number must be 191 characters or fewer.",
        path: ["inverterSerials"],
      });
    }
    const normalizedSerials = allSerials.map((serial) => serial.toLowerCase());
    if (new Set(normalizedSerials).size !== normalizedSerials.length) {
      context.addIssue({
        code: "custom",
        message: "Equipment serial numbers must be unique within the order.",
        path: ["inverterSerials"],
      });
    }
  })
  .transform((value) => ({
    ...value,
    commissionedAt: value.commissionedAt
      ? new Date(`${value.commissionedAt}T00:00:00.000Z`)
      : null,
    handedOverAt: value.handedOverAt
      ? new Date(`${value.handedOverAt}T00:00:00.000Z`)
      : null,
    warrantyStartAt: value.warrantyStartAt
      ? new Date(`${value.warrantyStartAt}T00:00:00.000Z`)
      : null,
    warrantyEndAt: value.warrantyEndAt
      ? new Date(`${value.warrantyEndAt}T00:00:00.000Z`)
      : null,
    equipmentSerials: [
      ...serialsFromLines(value.inverterSerials).map((serialNumber) => ({
        equipmentType: "INVERTER" as const,
        serialNumber,
      })),
      ...serialsFromLines(value.batterySerials).map((serialNumber) => ({
        equipmentType: "BATTERY" as const,
        serialNumber,
      })),
      ...serialsFromLines(value.panelSerials).map((serialNumber) => ({
        equipmentType: "SOLAR_PANEL" as const,
        serialNumber,
      })),
    ],
  }));

export type InstallationRecordInput = z.infer<
  typeof installationRecordInputSchema
>;
