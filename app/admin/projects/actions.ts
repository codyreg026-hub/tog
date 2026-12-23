"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import type { AdminActionState } from "@/app/admin/actions";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireAdminCapability, RoleAuthorizationError } from "@/lib/rbac";

class ProjectActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectActionError";
  }
}

function value(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function decimalSchema(maxWholeDigits: number, allowEmpty = false) {
  const pattern = new RegExp(`^\\d{1,${maxWholeDigits}}(?:\\.\\d{1,2})?$`);
  return z.string().trim().refine(
    (input) => (allowEmpty && input === "") || pattern.test(input),
    "Enter a valid number with up to 2 decimal places.",
  );
}

function isJsonChild(value: unknown): value is Prisma.InputJsonValue | null {
  return value === null || isJsonValue(value);
}

function isJsonValue(value: unknown): value is Prisma.InputJsonValue {
  if (
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.every(isJsonChild);
  }
  if (typeof value === "object" && value !== null) {
    return Object.values(value).every(isJsonChild);
  }
  return false;
}

function parseJsonField(input: string): Prisma.InputJsonValue | typeof Prisma.DbNull {
  if (!input.trim()) {
    return Prisma.DbNull;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new ProjectActionError("Equipment and performance fields must contain valid JSON.");
  }
  if (!isJsonValue(parsed)) {
    throw new ProjectActionError("Equipment and performance fields must contain a JSON object or array.");
  }
  return parsed;
}

function actionError(error: unknown): AdminActionState {
  if (error instanceof ProjectActionError || error instanceof RoleAuthorizationError) {
    return { error: error.message, success: null };
  }
  console.error("Case study action failed.", error);
  return {
    error: "The case study could not be saved. Check that the slug is unique and try again.",
    success: null,
  };
}

function decimalOrNull(input: string): Prisma.Decimal | null {
  return input === "" ? null : new Prisma.Decimal(input).toDecimalPlaces(2);
}

function makeSnapshot(input: {
  title: string;
  slug: string;
  location: string;
  clientType: string;
  summary: string;
  problem: string | null;
  solution: string | null;
  solarArrayKw: Prisma.Decimal;
  systemSizeKva: Prisma.Decimal | null;
  batteryCapacityKwh: Prisma.Decimal | null;
  estimatedMonthlyKplcSavingsKsh: Prisma.Decimal | null;
  installedEquipment: Prisma.JsonValue | null;
  performanceMetrics: Prisma.JsonValue | null;
  completedAt: Date;
}) {
  return {
    title: input.title,
    slug: input.slug,
    location: input.location,
    clientType: input.clientType || null,
    summary: input.summary,
    problem: input.problem,
    solution: input.solution,
    solarArrayKw: input.solarArrayKw.toString(),
    systemSizeKva: input.systemSizeKva?.toString() ?? null,
    batteryCapacityKwh: input.batteryCapacityKwh?.toString() ?? null,
    estimatedMonthlyKplcSavingsKsh:
      input.estimatedMonthlyKplcSavingsKsh?.toString() ?? null,
    installedEquipmentJson: JSON.stringify(input.installedEquipment),
    performanceMetricsJson: JSON.stringify(input.performanceMetrics),
    completedAt: input.completedAt.toISOString(),
  };
}

export async function saveCaseStudyAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdminCapability("projects");
  const parsed = z
    .object({
      caseStudyId: z.string().trim().max(191),
      title: z.string().trim().min(2).max(191),
      slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(191),
      location: z.string().trim().min(2).max(191),
      clientType: z.string().trim().max(191),
      solarArrayKw: decimalSchema(4).refine((input) => new Prisma.Decimal(input).gt(0), "Solar array size must be greater than zero."),
      systemSizeKva: decimalSchema(4, true).refine((input) => input === "" || new Prisma.Decimal(input).gt(0), "Inverter capacity must be greater than zero."),
      batteryCapacityKwh: decimalSchema(6, true).refine((input) => input === "" || new Prisma.Decimal(input).gt(0), "Battery capacity must be greater than zero."),
      estimatedMonthlyKplcSavingsKsh: decimalSchema(8, true),
      summary: z.string().trim().min(5).max(20_000),
      problem: z.string().trim().max(20_000),
      solution: z.string().trim().max(20_000),
      installedEquipment: z.string().max(20_000),
      performanceMetrics: z.string().max(20_000),
      completedAt: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .refine((date) => {
          const parsedDate = new Date(`${date}T00:00:00.000Z`);
          return Number.isFinite(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === date;
        }, "Choose a valid completion date."),
    })
    .safeParse({
      caseStudyId: value(formData, "caseStudyId"),
      title: value(formData, "title"),
      slug: value(formData, "slug"),
      location: value(formData, "location"),
      clientType: value(formData, "clientType"),
      solarArrayKw: value(formData, "solarArrayKw"),
      systemSizeKva: value(formData, "systemSizeKva"),
      batteryCapacityKwh: value(formData, "batteryCapacityKwh"),
      estimatedMonthlyKplcSavingsKsh: value(formData, "estimatedMonthlyKplcSavingsKsh"),
      summary: value(formData, "summary"),
      problem: value(formData, "problem"),
      solution: value(formData, "solution"),
      installedEquipment: value(formData, "installedEquipment"),
      performanceMetrics: value(formData, "performanceMetrics"),
      completedAt: value(formData, "completedAt"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid case study details.", success: null };
  }

  const solarArrayKw = new Prisma.Decimal(parsed.data.solarArrayKw);
  const systemSizeKva = decimalOrNull(parsed.data.systemSizeKva);
  const batteryCapacityKwh = decimalOrNull(parsed.data.batteryCapacityKwh);
  const estimatedMonthlyKplcSavingsKsh = decimalOrNull(
    parsed.data.estimatedMonthlyKplcSavingsKsh,
  );
  let equipmentData: Prisma.InputJsonValue | typeof Prisma.DbNull;
  let metricsData: Prisma.InputJsonValue | typeof Prisma.DbNull;
  try {
    equipmentData = parseJsonField(parsed.data.installedEquipment);
    metricsData = parseJsonField(parsed.data.performanceMetrics);
  } catch (error: unknown) {
    if (error instanceof ProjectActionError) {
      return { error: error.message, success: null };
    }
    throw error;
  }
  const fields = {
    title: parsed.data.title,
    slug: parsed.data.slug,
    location: parsed.data.location,
    clientType: parsed.data.clientType || null,
    description: parsed.data.summary,
    problem: parsed.data.problem || null,
    solution: parsed.data.solution || null,
    systemSizeKw: solarArrayKw,
    systemSizeKva,
    batteryCapacityKwh,
    estimatedMonthlyKplcSavingsKsh,
    installedEquipment: equipmentData,
    performanceMetrics: metricsData,
    completedAt: new Date(`${parsed.data.completedAt}T00:00:00.000Z`),
  };

  try {
    await prisma.$transaction(async (tx) => {
      if (parsed.data.caseStudyId) {
        const existing = await tx.installationCaseStudy.findUnique({
          where: { id: parsed.data.caseStudyId },
          select: {
            id: true,
            title: true,
            slug: true,
            location: true,
            clientType: true,
            description: true,
            problem: true,
            solution: true,
            systemSizeKw: true,
            systemSizeKva: true,
            batteryCapacityKwh: true,
            estimatedMonthlyKplcSavingsKsh: true,
            installedEquipment: true,
            performanceMetrics: true,
            completedAt: true,
          },
        });
        if (!existing) {
          throw new ProjectActionError("Case study not found.");
        }
        const updated = await tx.installationCaseStudy.update({
          where: { id: existing.id },
          data: fields,
        });
        await writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "case_study.updated",
          targetEntity: "InstallationCaseStudy",
          targetId: existing.id,
          metadata: {
            before: makeSnapshot({
              title: existing.title,
              slug: existing.slug,
              location: existing.location,
              clientType: existing.clientType ?? "",
              summary: existing.description,
              problem: existing.problem,
              solution: existing.solution,
              solarArrayKw: existing.systemSizeKw,
              systemSizeKva: existing.systemSizeKva,
              batteryCapacityKwh: existing.batteryCapacityKwh,
              estimatedMonthlyKplcSavingsKsh: existing.estimatedMonthlyKplcSavingsKsh,
              installedEquipment: existing.installedEquipment,
              performanceMetrics: existing.performanceMetrics,
              completedAt: existing.completedAt,
            }),
            after: makeSnapshot({
              title: updated.title,
              slug: updated.slug,
              location: updated.location,
              clientType: updated.clientType ?? "",
              summary: updated.description,
              problem: updated.problem,
              solution: updated.solution,
              solarArrayKw: updated.systemSizeKw,
              systemSizeKva: updated.systemSizeKva,
              batteryCapacityKwh: updated.batteryCapacityKwh,
              estimatedMonthlyKplcSavingsKsh: updated.estimatedMonthlyKplcSavingsKsh,
              installedEquipment: updated.installedEquipment,
              performanceMetrics: updated.performanceMetrics,
              completedAt: updated.completedAt,
            }),
          },
        });
      } else {
        const created = await tx.installationCaseStudy.create({
          data: fields,
          select: {
            id: true,
            title: true,
            slug: true,
            location: true,
            clientType: true,
            description: true,
            problem: true,
            solution: true,
            systemSizeKw: true,
            systemSizeKva: true,
            batteryCapacityKwh: true,
            estimatedMonthlyKplcSavingsKsh: true,
            installedEquipment: true,
            performanceMetrics: true,
            completedAt: true,
          },
        });
        await writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "case_study.created",
          targetEntity: "InstallationCaseStudy",
          targetId: created.id,
          metadata: { after: makeSnapshot({
            title: created.title,
            slug: created.slug,
            location: created.location,
            clientType: created.clientType ?? "",
            summary: created.description,
            problem: created.problem,
            solution: created.solution,
            solarArrayKw: created.systemSizeKw,
            systemSizeKva: created.systemSizeKva,
            batteryCapacityKwh: created.batteryCapacityKwh,
            estimatedMonthlyKplcSavingsKsh: created.estimatedMonthlyKplcSavingsKsh,
            installedEquipment: created.installedEquipment,
            performanceMetrics: created.performanceMetrics,
            completedAt: created.completedAt,
          }) },
        });
      }
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidatePath("/admin/projects");
  revalidatePath("/projects");
  revalidatePath("/book-survey");
  return { error: null, success: "Case study saved." };
}
