import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck, UserRound } from "lucide-react";
import { CustomerAccountForms } from "@/components/account/CustomerAccountForms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { requirePageRoleLevel } from "@/lib/rbac";
import { ROLE_RANKS, isUserRole, type UserRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

const roleLabels: Record<UserRole, string> = {
  CUSTOMER: "Customer",
  TECHNICIAN: "Technician",
  SALES_AGENT: "Sales Agent",
  OPERATIONS_MANAGER: "Operations Manager",
  SUPER_ADMIN: "Super Admin",
};

export default async function AccountPage() {
  const actor = await requirePageRoleLevel("CUSTOMER");

  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
    },
  });
  if (!user || !user.isActive) {
    redirect("/login");
  }
  if (!isUserRole(user.role)) {
    redirect("/");
  }

  const isCustomer = user.role === "CUSTOMER";

  return (
    <main className="min-h-[70vh] bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <Button asChild className="mb-6" variant="ghost">
          <Link
            href={
              isCustomer
                ? "/dashboard/customer"
                : user.role === "TECHNICIAN"
                  ? "/admin/field"
                  : "/admin"
            }
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {isCustomer
              ? "My Orders & Surveys"
              : user.role === "TECHNICIAN"
                ? "Field Portal"
                : "Admin Console"}
          </Link>
        </Button>

        <div className="mb-7">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
            {isCustomer ? (
              <UserRound aria-hidden="true" className="size-4" />
            ) : (
              <ShieldCheck aria-hidden="true" className="size-4" />
            )}
            {isCustomer ? "Customer account" : "Staff account"}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
            Profile
          </h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            {isCustomer
              ? "Review your account details and keep your contact number current."
              : "Your staff profile and access are managed centrally."}
          </p>
        </div>

        <section
          aria-label="Account details"
          className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-medium text-slate-500">Name</dt>
              <dd className="mt-1 font-semibold text-slate-950">{user.name}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Email</dt>
              <dd className="mt-1 break-all font-semibold text-slate-950">
                {user.email}
              </dd>
              {isCustomer ? (
                <p className="mt-1 text-xs text-slate-500">
                  Email changes require the verified account flow.
                </p>
              ) : null}
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Role</dt>
              <dd className="mt-1">
                <Badge className="border-brand-border bg-brand-soft text-brand-ink" variant="outline">
                  L{ROLE_RANKS[user.role]} · {roleLabels[user.role]}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Account status</dt>
              <dd className="mt-1">
                <Badge
                  className="border-emerald-200 bg-emerald-50 text-emerald-800"
                  variant="outline"
                >
                  Active
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Phone</dt>
              <dd className="mt-1 font-semibold text-slate-950">
                {user.phone ?? "Not set"}
              </dd>
            </div>
          </dl>
        </section>

        {isCustomer ? (
          <CustomerAccountForms name={user.name} phone={user.phone} />
        ) : (
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
            <h2 className="font-semibold text-amber-950">
              Staff profiles are read-only
            </h2>
            <p className="mt-2 text-sm leading-6 text-amber-900">
              Staff details, roles, account status, and credentials are managed by a
              Super Admin. Self-service profile edits and password changes are
              disabled for staff accounts. Contact the Super Admin if something
              needs updating.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
