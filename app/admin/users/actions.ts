"use server";

import { revalidatePath } from "next/cache";
import { hashPassword } from "better-auth/crypto";
import type { Prisma, UserRole } from "@prisma/client";
import { z } from "zod";
import type { AdminActionState } from "@/app/admin/actions";
import { writeAuditLog } from "@/lib/audit";
import {
  canCreateManagedUser,
  canManageUser,
  canResetStaffPassword,
  requireRoleLevel,
  RoleAuthorizationError,
} from "@/lib/rbac";
import { ADMIN_CAPABILITIES, type AdminCapabilities } from "@/lib/roles";
import { normalizedKenyanPhoneSchema } from "@/lib/kenyan-phone";
import { prisma } from "@/lib/prisma";

const userIdSchema = z.string().trim().min(1).max(191);
const managedUserRoleSchema = z.enum([
  "CUSTOMER",
  "TECHNICIAN",
  "SALES_AGENT",
  "OPERATIONS_MANAGER",
]);
const roleAssignmentSchema = z
  .string()
  .trim()
  .max(200)
  .regex(
    /^(?:STANDARD:(?:CUSTOMER|TECHNICIAN|SALES_AGENT|OPERATIONS_MANAGER)|CUSTOM:[A-Za-z0-9_-]{1,191})$/,
    "Choose a valid built-in or custom role.",
  );
const staffPasswordSchema = z
  .object({
    targetUserId: userIdSchema,
    newPassword: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  })
  .strict()
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });
const managedUserSchema = z
  .object({
    name: z.string().trim().min(2).max(191),
    email: z.string().trim().toLowerCase().email().max(191),
    phone: normalizedKenyanPhoneSchema,
    role: roleAssignmentSchema,
    password: z
      .string()
      .min(12, "Use at least 12 characters.")
      .max(128)
      .regex(/[a-z]/, "Include at least one lowercase letter.")
      .regex(/[A-Z]/, "Include at least one uppercase letter.")
      .regex(/[0-9]/, "Include at least one number.")
      .regex(/[^A-Za-z0-9]/, "Include at least one symbol."),
    confirmPassword: z.string().min(1).max(128),
  })
  .strict()
  .refine((value) => value.password === value.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });
const customRoleSchema = z
  .object({
    customRoleId: userIdSchema.or(z.literal("")),
    name: z.string().trim().min(2).max(191),
    description: z.string().trim().max(5000),
    baseRole: z.enum(["TECHNICIAN", "SALES_AGENT", "OPERATIONS_MANAGER"]),
    isActive: z.boolean(),
    permissions: z.object({
      dispatch: z.boolean(),
      orders: z.boolean(),
      refunds: z.boolean(),
      surveys: z.boolean(),
      quotes: z.boolean(),
      catalog: z.boolean(),
      projects: z.boolean(),
      blog: z.boolean(),
      settings: z.boolean(),
    }).strict(),
  })
  .strict();

class StaffActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StaffActionError";
  }
}

function formValue(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function actionError(error: unknown): AdminActionState {
  if (error instanceof StaffActionError || error instanceof RoleAuthorizationError) {
    return { error: error.message, success: null };
  }
  console.error("Staff administration action failed.", {
    errorName: error instanceof Error ? error.name : "UnknownError",
    errorCode:
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string"
        ? error.code
        : undefined,
  });
  return {
    error: "The staff change could not be completed. Refresh the list and try again.",
    success: null,
  };
}

function getErrorCode(error: unknown): string | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }
  return null;
}

function formatManagedUserValidationError(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) {
    return "Invalid account details.";
  }
  const field = issue.path[0];
  const fieldName = typeof field === "string" ? field : "account details";
  return `Invalid ${fieldName}: ${issue.message}`;
}

function getCapabilityFlags(formData: FormData): AdminCapabilities {
  return Object.fromEntries(
    ADMIN_CAPABILITIES.map((capability) => [
      capability,
      formData.get(`permission_${capability}`) === "on",
    ]),
  ) as AdminCapabilities;
}

function customRoleSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

type ManagedRoleAssignment = {
  role: z.infer<typeof managedUserRoleSchema>;
  customRoleId: string | null;
  customRoleName: string | null;
};

async function resolveManagedRoleAssignment(
  tx: Prisma.TransactionClient,
  selection: string,
  actorRole: UserRole,
): Promise<ManagedRoleAssignment> {
  if (selection.startsWith("CUSTOM:")) {
    if (actorRole !== "SUPER_ADMIN") {
      throw new StaffActionError("Only a Super Admin may assign a custom staff role.");
    }
    const customRoleId = selection.slice("CUSTOM:".length);
    const customRole = await tx.customRole.findUnique({
      where: { id: customRoleId },
      select: { id: true, name: true, baseRole: true, isActive: true },
    });
    if (!customRole || !customRole.isActive) {
      throw new StaffActionError("Choose an active custom staff role.");
    }
    const role: ManagedRoleAssignment["role"] = customRole.baseRole;
    if (!canCreateManagedUser(actorRole, role)) {
      throw new StaffActionError("You cannot assign this role.");
    }
    return {
      role,
      customRoleId: customRole.id,
      customRoleName: customRole.name,
    };
  }

  const role = managedUserRoleSchema.parse(
    selection.slice("STANDARD:".length),
  );
  if (!canCreateManagedUser(actorRole, role)) {
    throw new StaffActionError(
      role === "CUSTOMER"
        ? "Only Sales Agents and higher may create customer accounts."
        : "Only a Super Admin may create staff accounts.",
    );
  }
  return { role, customRoleId: null, customRoleName: null };
}

function revalidateStaffViews(): void {
  revalidatePath("/admin/users");
  revalidatePath("/admin/audit");
  revalidatePath("/admin");
}

async function assertActiveSuperAdminRemains(
  tx: Prisma.TransactionClient,
): Promise<void> {
  const count = await tx.user.count({
    where: { role: "SUPER_ADMIN", isActive: true },
  });
  if (count < 1) {
    throw new StaffActionError("At least one active Super Admin must remain.");
  }
}

export async function createManagedUserAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireRoleLevel("SALES_AGENT");
  const parsed = managedUserSchema.safeParse({
    name: formValue(formData, "name"),
    email: formValue(formData, "email"),
    phone: formValue(formData, "phone"),
    role: formValue(formData, "role"),
    password: formValue(formData, "password"),
    confirmPassword: formValue(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return {
      error: formatManagedUserValidationError(parsed.error),
      success: null,
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const assignment = await resolveManagedRoleAssignment(
        tx,
        parsed.data.role,
        actor.role,
      );
      const existing = await tx.user.findUnique({
        where: { email: parsed.data.email },
        select: { id: true },
      });
      if (existing) {
        throw new StaffActionError("An account with this email already exists.");
      }

      const passwordHash = await hashPassword(parsed.data.password);
      const user = await tx.user.create({
        data: {
          name: parsed.data.name,
          email: parsed.data.email,
          phone: parsed.data.phone,
          role: assignment.role,
          customRoleId: assignment.customRoleId,
          isActive: true,
          emailVerified: true,
        },
        select: { id: true },
      });
      await tx.account.create({
        data: {
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: passwordHash,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "MANAGED_USER_CREATED",
        targetEntity: "User",
        targetId: user.id,
        metadata: {
          name: parsed.data.name,
          email: parsed.data.email,
          phone: parsed.data.phone,
          role: assignment.role,
          customRoleId: assignment.customRoleId,
          customRoleName: assignment.customRoleName,
        },
      });
    });
  } catch (error: unknown) {
    if (getErrorCode(error) === "P2002") {
      return {
        error: "An account with this email already exists.",
        success: null,
      };
    }
    return actionError(error);
  }

  revalidateStaffViews();
  return {
    error: null,
    success:
      "Account created. Share the initial password with the user through a separate secure channel.",
  };
}

export async function saveCustomRoleAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireRoleLevel("SUPER_ADMIN");
  const parsed = customRoleSchema.safeParse({
    customRoleId: formValue(formData, "customRoleId"),
    name: formValue(formData, "name"),
    description: formValue(formData, "description"),
    baseRole: formValue(formData, "baseRole"),
    isActive: formData.get("isActive") === "on",
    permissions: getCapabilityFlags(formData),
  });
  if (!parsed.success) {
    return {
      error: formatManagedUserValidationError(parsed.error),
      success: null,
    };
  }

  const slug = customRoleSlug(parsed.data.name);
  if (!slug) {
    return {
      error: "Enter a role name that contains letters or numbers.",
      success: null,
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (!parsed.data.customRoleId) {
        const role = await tx.customRole.create({
          data: {
            name: parsed.data.name,
            slug,
            description: parsed.data.description,
            baseRole: parsed.data.baseRole,
            permissionsJson: JSON.stringify(parsed.data.permissions),
            isActive: parsed.data.isActive,
          },
          select: { id: true },
        });
        await writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "CUSTOM_ROLE_CREATED",
          targetEntity: "CustomRole",
          targetId: role.id,
          metadata: {
            name: parsed.data.name,
            slug,
            baseRole: parsed.data.baseRole,
            isActive: parsed.data.isActive,
            permissions: parsed.data.permissions,
          },
        });
        return;
      }

      const before = await tx.customRole.findUnique({
        where: { id: parsed.data.customRoleId },
        select: {
          id: true,
          name: true,
          baseRole: true,
          isActive: true,
        },
      });
      if (!before) {
        throw new StaffActionError("Custom role not found.");
      }
      const updated = await tx.customRole.update({
        where: { id: before.id },
        data: {
          name: parsed.data.name,
          slug,
          description: parsed.data.description,
          baseRole: parsed.data.baseRole,
          permissionsJson: JSON.stringify(parsed.data.permissions),
          isActive: parsed.data.isActive,
        },
        select: { id: true, name: true, slug: true, baseRole: true, isActive: true },
      });
      const assignedUsers = await tx.user.findMany({
        where: { customRoleId: before.id },
        select: { id: true },
      });
      if (before.baseRole !== parsed.data.baseRole) {
        await tx.user.updateMany({
          where: { customRoleId: before.id },
          data: { role: parsed.data.baseRole },
        });
      }
      const revokedSessions =
        assignedUsers.length > 0
          ? await tx.session.deleteMany({
              where: { userId: { in: assignedUsers.map((user) => user.id) } },
            })
          : { count: 0 };
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "CUSTOM_ROLE_UPDATED",
        targetEntity: "CustomRole",
        targetId: updated.id,
        metadata: {
          before: {
            name: before.name,
            baseRole: before.baseRole,
            isActive: before.isActive,
          },
          after: {
            name: updated.name,
            slug: updated.slug,
            baseRole: updated.baseRole,
            isActive: updated.isActive,
            permissions: parsed.data.permissions,
          },
          assignedUsers: assignedUsers.length,
          sessionsRevoked: revokedSessions.count,
        },
      });
    });
  } catch (error: unknown) {
    if (getErrorCode(error) === "P2002") {
      return {
        error: "A custom role with this name or generated slug already exists.",
        success: null,
      };
    }
    return actionError(error);
  }

  revalidateStaffViews();
  return { error: null, success: "Custom role saved." };
}

export async function updateUserRole(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireRoleLevel("SUPER_ADMIN");
  const parsed = z
    .object({
      targetUserId: userIdSchema,
      newRole: roleAssignmentSchema,
    })
    .safeParse({
      targetUserId: formValue(formData, "targetUserId"),
      newRole: formValue(formData, "newRole"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid staff role.", success: null };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: parsed.data.targetUserId },
        select: {
          id: true,
          name: true,
          role: true,
          customRoleId: true,
          isActive: true,
        },
      });
      if (!target) {
        throw new StaffActionError("Staff account not found.");
      }
      if (target.id === actor.id) {
        throw new StaffActionError("You cannot modify your own staff account.");
      }
      if (!canManageUser(actor.role, target.role)) {
        throw new StaffActionError("You may only manage accounts below your own rank.");
      }
      const assignment = await resolveManagedRoleAssignment(
        tx,
        parsed.data.newRole,
        actor.role,
      );
      if (
        target.role === assignment.role &&
        target.customRoleId === assignment.customRoleId
      ) {
        throw new StaffActionError("That account already has the selected role.");
      }

      await assertActiveSuperAdminRemains(tx);
      const changed = await tx.user.updateMany({
        where: {
          id: target.id,
          role: target.role,
          customRoleId: target.customRoleId,
        },
        data: {
          role: assignment.role,
          customRoleId: assignment.customRoleId,
        },
      });
      if (changed.count !== 1) {
        throw new StaffActionError("The staff account changed concurrently. Refresh and retry.");
      }
      const revokedSessions = await tx.session.deleteMany({
        where: { userId: target.id },
      });
      await assertActiveSuperAdminRemains(tx);
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "USER_ROLE_UPDATED",
        targetEntity: "User",
        targetId: target.id,
        metadata: {
          name: target.name,
          previousRole: target.role,
          previousCustomRoleId: target.customRoleId,
          newRole: assignment.role,
          newCustomRoleId: assignment.customRoleId,
          newCustomRoleName: assignment.customRoleName,
          revokedSessions: revokedSessions.count,
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateStaffViews();
  return { error: null, success: "Staff role updated." };
}

export async function toggleUserActiveStatus(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireRoleLevel("SUPER_ADMIN");
  const parsed = z
    .object({
      targetUserId: userIdSchema,
      isActive: z.enum(["true", "false"]).transform((value) => value === "true"),
    })
    .safeParse({
      targetUserId: formValue(formData, "targetUserId"),
      isActive: formValue(formData, "isActive"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid account status.", success: null };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: parsed.data.targetUserId },
        select: { id: true, name: true, role: true, isActive: true },
      });
      if (!target) {
        throw new StaffActionError("Staff account not found.");
      }
      if (target.id === actor.id) {
        throw new StaffActionError("You cannot suspend or reactivate your own account.");
      }
      if (!canManageUser(actor.role, target.role)) {
        throw new StaffActionError("You may only manage accounts below your own rank.");
      }
      if (target.isActive === parsed.data.isActive) {
        throw new StaffActionError(
          parsed.data.isActive ? "That account is already active." : "That account is already suspended.",
        );
      }

      await assertActiveSuperAdminRemains(tx);
      const changed = await tx.user.updateMany({
        where: {
          id: target.id,
          role: target.role,
          isActive: target.isActive,
        },
        data: { isActive: parsed.data.isActive },
      });
      if (changed.count !== 1) {
        throw new StaffActionError("The staff account changed concurrently. Refresh and retry.");
      }

      const sessions = parsed.data.isActive
        ? { count: 0 }
        : await tx.session.deleteMany({
            where: { userId: target.id, expiresAt: { gt: new Date() } },
          });
      await assertActiveSuperAdminRemains(tx);
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "USER_STATUS_UPDATED",
        targetEntity: "User",
        targetId: target.id,
        metadata: {
          name: target.name,
          role: target.role,
          previousIsActive: target.isActive,
          newIsActive: parsed.data.isActive,
          activeSessionsRevoked: sessions.count,
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateStaffViews();
  return { error: null, success: "Account status updated." };
}

export async function resetStaffPassword(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireRoleLevel("SUPER_ADMIN");
  const parsed = staffPasswordSchema.safeParse({
    targetUserId: formValue(formData, "targetUserId"),
    newPassword: formValue(formData, "newPassword"),
    confirmPassword: formValue(formData, "confirmPassword"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the password fields.",
      success: null,
    };
  }

  try {
    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: parsed.data.targetUserId },
        select: { id: true, role: true },
      });
      if (!target) {
        throw new StaffActionError("Staff account not found.");
      }
      if (!canResetStaffPassword(actor.id, actor.role, target.id, target.role)) {
        throw new StaffActionError(
          "You may only reset the password of a different staff member below your rank.",
        );
      }

      const updatedAccount = await tx.account.updateMany({
        where: {
          userId: target.id,
          accountId: target.id,
          providerId: "credential",
        },
        data: { password: passwordHash },
      });
      if (updatedAccount.count !== 1) {
        throw new StaffActionError(
          "The staff account has no password credential to reset.",
        );
      }

      const revokedSessions = await tx.session.deleteMany({
        where: { userId: target.id },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "STAFF_PASSWORD_RESET",
        targetEntity: "User",
        targetId: target.id,
        metadata: {
          targetRole: target.role,
          revokedSessions: revokedSessions.count,
        },
      });
    });
  } catch (error: unknown) {
    return actionError(error);
  }

  revalidateStaffViews();
  return { error: null, success: "Staff password reset and existing sessions revoked." };
}
