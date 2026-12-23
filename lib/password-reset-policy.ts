import type { UserRole } from "@/lib/roles";

export function isEligibleCustomerPasswordReset(
  user: { role: UserRole; isActive: boolean } | null,
): boolean {
  return user?.role === "CUSTOMER" && user.isActive;
}
