import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isUserRole, hasMinRole } from "@/lib/roles";

export default async function PortalRedirect() {
  const session = await getCurrentUser();
  if (!session) {
    redirect("/login");
  }

  if (!isUserRole(session.user.role)) {
    redirect("/");
  }

  redirect(
    hasMinRole(session.user.role, "TECHNICIAN")
      ? "/admin"
      : "/dashboard/customer",
  );
}
