"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AdminActionState } from "@/app/admin/actions";
import { writeAuditLog } from "@/lib/audit";
import {
  createGoLiveSignOffAuditEntry,
  GoLiveSignOffError,
  REQUIRED_READINESS_DRILLS,
} from "@/lib/go-live-readiness";
import { getGoLiveReadinessData } from "@/lib/go-live-readiness-data";
import { prisma } from "@/lib/prisma";
import { requireRoleLevel, RoleAuthorizationError } from "@/lib/rbac";

const signOffInputSchema = z.object({
  notes: z.string().trim().min(20).max(2000),
  completedDrillIds: z
    .array(z.string())
    .length(REQUIRED_READINESS_DRILLS.length),
});

export async function recordGoLiveReadinessSignOffAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  try {
    const actor = await requireRoleLevel("SUPER_ADMIN");
    const parsedInput = signOffInputSchema.safeParse({
      notes: formData.get("notes"),
      completedDrillIds: formData.getAll("completedDrillIds"),
    });
    if (!parsedInput.success) {
      return {
        error:
          "Add sign-off notes and confirm that every required drill passed.",
        success: null,
      };
    }

    await prisma.$transaction(async (tx) => {
      const readiness = await getGoLiveReadinessData(tx);
      const auditEntry = createGoLiveSignOffAuditEntry({
        actorId: actor.id,
        actorRole: actor.role,
        notes: parsedInput.data.notes,
        completedDrillIds: parsedInput.data.completedDrillIds,
        readiness,
      });
      await writeAuditLog(tx, auditEntry);
    });

    revalidatePath("/admin/readiness");
    revalidatePath("/admin/audit");
    return {
      error: null,
      success: "Go-live readiness sign-off recorded in the audit log.",
    };
  } catch (error: unknown) {
    if (
      error instanceof GoLiveSignOffError ||
      error instanceof RoleAuthorizationError
    ) {
      return { error: error.message, success: null };
    }
    console.error("Could not record go-live readiness sign-off.", error);
    return {
      error: "Sign-off could not be recorded. Refresh and retry.",
      success: null,
    };
  }
}
