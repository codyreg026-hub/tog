"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SmartPromptBanner } from "@/components/ui/SmartPromptBanner";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  ADMIN_CAPABILITIES,
  ROLE_RANKS,
  canManageUser,
  getAuthorityTierLabel,
  getDefaultAdminCapabilities,
  getDefaultRoleTitle,
  type AdminCapabilities,
  type AdminCapability,
  type UserRole,
} from "@/lib/roles";
import {
  createManagedUserAction,
  resetStaffPassword,
  saveCustomRoleAction,
  toggleUserActiveStatus,
  updateUserRole,
} from "@/app/admin/users/actions";

type StaffRole = Exclude<UserRole, "CUSTOMER" | "SUPER_ADMIN">;
type AdminTab = "accounts" | "roles" | "create";
type AccountFilter = "all" | "staff" | "customers" | "suspended";

export type UsersWorkspaceAccount = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  customRoleId: string | null;
  customRole: {
    name: string;
    isActive: boolean;
    baseRole: StaffRole;
  } | null;
  isActive: boolean;
  createdAt: string;
};

export type UsersWorkspaceRole = {
  id: string;
  name: string;
  description: string;
  baseRole: StaffRole;
  isActive: boolean;
  capabilities: AdminCapabilities;
};

const roles: UserRole[] = [
  "CUSTOMER",
  "TECHNICIAN",
  "SALES_AGENT",
  "OPERATIONS_MANAGER",
  "SUPER_ADMIN",
];

const capabilityTitles: Record<AdminCapability, string> = {
  dispatch: "Field dispatch",
  orders: "Orders",
  refunds: "Refunds",
  surveys: "Site surveys",
  quotes: "Custom quotes",
  catalog: "Catalog and stock",
  projects: "Case studies",
  blog: "Knowledge hub",
  settings: "Site settings",
};

const accountFilters: { value: AccountFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "staff", label: "Staff" },
  { value: "customers", label: "Customers" },
  { value: "suspended", label: "Suspended" },
];

function isAdminTab(value: string | null): value is AdminTab {
  return value === "accounts" || value === "roles" || value === "create";
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getRoleBadgeClass(role: UserRole): string {
  if (role === "SUPER_ADMIN") return "border-violet-200 bg-violet-50 text-violet-900";
  if (role === "OPERATIONS_MANAGER") return "border-amber-200 bg-amber-50 text-amber-900";
  if (role === "SALES_AGENT") return "border-sky-200 bg-sky-50 text-sky-900";
  if (role === "TECHNICIAN") return "border-emerald-200 bg-emerald-50 text-emerald-900";
  return "border-slate-200 bg-slate-50 text-slate-700";
}

function CreateAccountForm({
  isSuperAdmin,
  customRoles,
}: {
  isSuperAdmin: boolean;
  customRoles: UsersWorkspaceRole[];
}) {
  return (
    <Card className="border-slate-200 bg-white">
      <CardHeader>
        <CardTitle className="text-lg">
          {isSuperAdmin ? "Create Staff or Customer Account" : "Create Customer Account"}
        </CardTitle>
        <p className="text-sm leading-6 text-slate-600">
          The initial password is not emailed. Share it through a separate secure channel
          and ask the user to change it after signing in.
        </p>
      </CardHeader>
      <CardContent>
        <AdminActionForm
          action={createManagedUserAction}
          className="grid gap-4 sm:grid-cols-2"
          submitClassName="bg-brand text-brand-ink hover:bg-brand-hover"
          submitLabel="Create account"
        >
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Full name
            <Input autoComplete="name" maxLength={191} name="name" required />
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Email
            <Input autoComplete="email" maxLength={191} name="email" required type="email" />
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Kenyan mobile number
            <Input
              autoComplete="tel"
              maxLength={32}
              name="phone"
              placeholder="0712 345 678 or +254 712 345 678"
              required
              type="tel"
            />
          </label>
          {isSuperAdmin ? (
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Account role
              <select
                className="h-10 rounded-md border border-input bg-white px-3 text-sm"
                defaultValue="STANDARD:CUSTOMER"
                name="role"
              >
                {roles.filter((role) => role !== "SUPER_ADMIN").map((role) => (
                  <option key={role} value={`STANDARD:${role}`}>
                    {getAuthorityTierLabel(role)} — {getDefaultRoleTitle(role)}
                  </option>
                ))}
                {customRoles.filter((role) => role.isActive).map((role) => (
                  <option key={role.id} value={`CUSTOM:${role.id}`}>
                    {getAuthorityTierLabel(role.baseRole)} — {role.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <input name="role" type="hidden" value="STANDARD:CUSTOMER" />
              <p className="self-center text-sm text-slate-600">
                {getAuthorityTierLabel("CUSTOMER")} — {getDefaultRoleTitle("CUSTOMER")}
              </p>
            </>
          )}
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Initial password
            <Input
              autoComplete="new-password"
              maxLength={128}
              minLength={12}
              name="password"
              required
              type="password"
            />
            <span className="text-xs font-normal text-slate-500">
              At least 12 characters with uppercase, lowercase, a number, and a symbol.
            </span>
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Confirm password
            <Input
              autoComplete="new-password"
              maxLength={128}
              minLength={12}
              name="confirmPassword"
              required
              type="password"
            />
          </label>
        </AdminActionForm>
      </CardContent>
    </Card>
  );
}

function CustomRoleEditor({
  role,
  defaultOpen = false,
}: {
  role?: UsersWorkspaceRole;
  defaultOpen?: boolean;
}) {
  const defaultBaseRole = role?.baseRole ?? "SALES_AGENT";
  const permissions = role?.capabilities ?? getDefaultAdminCapabilities(defaultBaseRole);

  return (
    <details
      className="group rounded-xl border border-slate-200 bg-white"
      open={defaultOpen}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block truncate font-semibold text-slate-900">
            {role ? `Edit ${role.name}` : "New Custom Role"}
          </span>
          <span className="mt-1 block text-xs text-slate-500">
            {role
              ? `${getAuthorityTierLabel(role.baseRole)} · ${role.isActive ? "Active" : "Inactive"}`
              : "Define a staff job title, tier, and module access"}
          </span>
        </span>
        <span aria-hidden="true" className="text-lg text-slate-400 transition group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="border-t border-slate-100 p-4">
        <AdminActionForm
          action={saveCustomRoleAction}
          className="grid gap-4 sm:grid-cols-2"
          submitLabel={role ? "Save changes" : "Create custom role"}
        >
          <input name="customRoleId" type="hidden" value={role?.id ?? ""} />
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Job title
            <Input defaultValue={role?.name ?? ""} maxLength={191} name="name" required />
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Authority tier
            <select
              className="h-10 rounded-md border border-input bg-white px-3 text-sm"
              defaultValue={defaultBaseRole}
              name="baseRole"
            >
              {(["TECHNICIAN", "SALES_AGENT", "OPERATIONS_MANAGER"] as StaffRole[]).map(
                (baseRole) => (
                  <option key={baseRole} value={baseRole}>
                    {getAuthorityTierLabel(baseRole)}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
            Description
            <textarea
              className="min-h-16 rounded-md border border-input bg-white px-3 py-2 text-sm"
              defaultValue={role?.description ?? ""}
              maxLength={5000}
              name="description"
            />
          </label>
          <fieldset className="grid gap-2 sm:col-span-2">
            <legend className="mb-1 text-sm font-semibold text-slate-700">
              Admin modules and capabilities
            </legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {ADMIN_CAPABILITIES.map((capability) => (
                <label
                  className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
                  key={capability}
                >
                  <input
                    defaultChecked={permissions[capability]}
                    name={`permission_${capability}`}
                    type="checkbox"
                  />
                  {capabilityTitles[capability]}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 sm:col-span-2">
            <input defaultChecked={role?.isActive ?? true} name="isActive" type="checkbox" />
            Active and available for staff assignment
          </label>
        </AdminActionForm>
      </div>
    </details>
  );
}

function AccountsDirectory({
  accounts,
  customRoles,
  actorId,
  actorRole,
}: {
  accounts: UsersWorkspaceAccount[];
  customRoles: UsersWorkspaceRole[];
  actorId: string;
  actorRole: UserRole;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AccountFilter>("all");
  const [expandedAccountId, setExpandedAccountId] = useState<string | null>(null);

  const filteredAccounts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return accounts.filter((account) => {
      const matchesQuery =
        !normalizedQuery ||
        [account.name, account.email, account.phone ?? ""]
          .some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
      const matchesFilter =
        filter === "all" ||
        (filter === "staff" && account.role !== "CUSTOMER") ||
        (filter === "customers" && account.role === "CUSTOMER") ||
        (filter === "suspended" && !account.isActive);
      return matchesQuery && matchesFilter;
    });
  }, [accounts, filter, query]);

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(14rem,1fr)_auto] sm:items-center">
        <label className="relative block">
          <span className="sr-only">Search accounts by name, email, or phone</span>
          <Input
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, email, or phone"
            type="search"
            value={query}
          />
        </label>
        <p aria-live="polite" className="text-sm text-slate-500">
          {filteredAccounts.length} of {accounts.length} accounts
        </p>
      </div>
      <div aria-label="Filter accounts" className="flex flex-wrap gap-2" role="group">
        {accountFilters.map((item) => (
          <Button
            aria-pressed={filter === item.value}
            className={
              filter === item.value
                ? "bg-brand text-brand-ink hover:bg-brand-hover"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }
            key={item.value}
            onClick={() => setFilter(item.value)}
            size="sm"
            type="button"
            variant={filter === item.value ? "default" : "outline"}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-2">
        {filteredAccounts.map((account) => {
          const canManage =
            account.id !== actorId && canManageUser(actorRole, account.role);
          const expanded = expandedAccountId === account.id;
          const assignableRoles = roles.filter(
            (role) => role !== "SUPER_ADMIN" && canManageUser(actorRole, role),
          );
          return (
            <Card className="gap-0 border-slate-200 bg-white py-0 shadow-none" key={account.id}>
              <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-950">{account.name}</p>
                    {account.id === actorId ? (
                      <Badge variant="secondary">You</Badge>
                    ) : null}
                    <Badge className={getRoleBadgeClass(account.role)} variant="outline">
                      {account.customRole?.name ?? getDefaultRoleTitle(account.role)}
                    </Badge>
                    <Badge className="border-slate-200 bg-slate-50 text-slate-700" variant="outline">
                      {getAuthorityTierLabel(account.role)}
                    </Badge>
                    <Badge
                      className={
                        account.isActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-red-200 bg-red-50 text-red-800"
                      }
                      variant="outline"
                    >
                      {account.isActive ? "Active" : "Suspended"}
                    </Badge>
                    {account.customRole && !account.customRole.isActive ? (
                      <Badge className="border-red-200 bg-red-50 text-red-800" variant="outline">
                        Role inactive
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 break-all text-sm text-slate-600">
                    {account.email}{account.phone ? ` · ${account.phone}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Created {formatDate(account.createdAt)}
                  </p>
                </div>
                {canManage ? (
                  <Button
                    aria-expanded={expanded}
                    className="shrink-0"
                    onClick={() =>
                      setExpandedAccountId(expanded ? null : account.id)
                    }
                    size="sm"
                    type="button"
                    variant={expanded ? "secondary" : "outline"}
                  >
                    {expanded ? "Close" : "Manage"}
                  </Button>
                ) : null}
              </div>

              {canManage && expanded ? (
                <div className="grid gap-4 border-t border-slate-100 bg-slate-50/70 p-4 lg:grid-cols-3">
                  <AdminActionForm
                    action={updateUserRole}
                    className="sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
                    submitLabel="Assign role"
                  >
                    <input name="targetUserId" type="hidden" value={account.id} />
                    <label className="grid gap-1 text-xs font-semibold text-slate-600">
                      Assign role
                      <select
                        className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800"
                        defaultValue={
                          account.customRoleId && account.customRole?.isActive
                            ? `CUSTOM:${account.customRoleId}`
                            : `STANDARD:${account.role}`
                        }
                        name="newRole"
                      >
                        {assignableRoles.map((role) => (
                          <option key={role} value={`STANDARD:${role}`}>
                            {getAuthorityTierLabel(role)} — {getDefaultRoleTitle(role)}
                          </option>
                        ))}
                        {customRoles
                          .filter(
                            (customRole) =>
                              customRole.isActive &&
                              canManageUser(actorRole, customRole.baseRole),
                          )
                          .map((customRole) => (
                            <option key={customRole.id} value={`CUSTOM:${customRole.id}`}>
                              {getAuthorityTierLabel(customRole.baseRole)} — {customRole.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  </AdminActionForm>

                  <AdminActionForm
                    action={toggleUserActiveStatus}
                    submitClassName={
                      account.isActive
                        ? "bg-red-700 text-white hover:bg-red-800"
                        : "bg-emerald-700 text-white hover:bg-emerald-800"
                    }
                    submitLabel={account.isActive ? "Suspend account" : "Reactivate account"}
                  >
                    <input name="targetUserId" type="hidden" value={account.id} />
                    <input
                      name="isActive"
                      type="hidden"
                      value={account.isActive ? "false" : "true"}
                    />
                  </AdminActionForm>

                  {account.role !== "CUSTOMER" ? (
                    <AdminActionForm
                      action={resetStaffPassword}
                      submitClassName="bg-slate-800 text-white hover:bg-slate-900"
                      submitLabel="Reset staff password"
                    >
                      <input name="targetUserId" type="hidden" value={account.id} />
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        New password
                        <Input
                          autoComplete="new-password"
                          maxLength={128}
                          minLength={8}
                          name="newPassword"
                          required
                          type="password"
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Confirm new password
                        <Input
                          autoComplete="new-password"
                          maxLength={128}
                          minLength={8}
                          name="confirmPassword"
                          required
                          type="password"
                        />
                      </label>
                    </AdminActionForm>
                  ) : null}
                </div>
              ) : null}
            </Card>
          );
        })}
        {filteredAccounts.length === 0 ? (
          <SmartPromptBanner
            description="Adjust the search term or account status filter to find staff and customers."
            title="No accounts match these filters"
          />
        ) : null}
      </div>
    </div>
  );
}

export function UsersRolesWorkspace({
  accounts,
  customRoles,
  isSuperAdmin,
  actorId,
  actorRole,
}: {
  accounts: UsersWorkspaceAccount[];
  customRoles: UsersWorkspaceRole[];
  isSuperAdmin: boolean;
  actorId: string;
  actorRole: UserRole;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryTab = searchParams.get("tab");
  const activeTab = isAdminTab(queryTab) ? queryTab : "accounts";

  function changeTab(tab: string) {
    if (!isAdminTab(tab)) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  if (!isSuperAdmin) {
    return <CreateAccountForm customRoles={customRoles} isSuperAdmin={false} />;
  }

  const staffCount = accounts.filter((account) => account.role !== "CUSTOMER").length;
  const activeSuperAdminCount = accounts.filter(
    (account) => account.role === "SUPER_ADMIN" && account.isActive,
  ).length;
  const suspendedCount = accounts.filter((account) => !account.isActive).length;
  const stats = [
    { label: "Total accounts", value: accounts.length },
    { label: "Staff accounts", value: staffCount },
    { label: "Active Super Admins", value: activeSuperAdminCount },
    { label: "Suspended accounts", value: suspendedCount },
  ];

  return (
    <div className="grid gap-5">
      <section aria-label="Account summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card className="gap-2 border-slate-200 bg-white py-4 shadow-none" key={stat.label}>
            <CardContent className="flex items-center justify-between gap-2 px-4">
              <span className="text-sm text-slate-600">{stat.label}</span>
              <span className="text-2xl font-bold text-slate-950">{stat.value}</span>
            </CardContent>
          </Card>
        ))}
      </section>

      <Tabs onValueChange={changeTab} value={activeTab}>
        <TabsList className="grid h-auto w-full grid-cols-3 sm:w-fit">
          <TabsTrigger value="accounts">Accounts</TabsTrigger>
          <TabsTrigger value="roles">Custom Roles</TabsTrigger>
          <TabsTrigger value="create">Create Account</TabsTrigger>
        </TabsList>

        <TabsContent className="mt-4" value="accounts">
          <AccountsDirectory
            accounts={accounts}
            actorId={actorId}
            actorRole={actorRole}
            customRoles={customRoles}
          />
        </TabsContent>

        <TabsContent className="mt-4" value="roles">
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.2fr)]">
            <CustomRoleEditor defaultOpen={false} />
            <div className="grid gap-2">
              {customRoles.map((role) => {
                const activeCapabilities = ADMIN_CAPABILITIES.filter(
                  (capability) => role.capabilities[capability],
                );
                return (
                  <Card className="gap-0 border-slate-200 bg-white py-0 shadow-none" key={role.id}>
                    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-950">{role.name}</p>
                          <Badge className="border-slate-200 bg-slate-50 text-slate-700" variant="outline">
                            {getAuthorityTierLabel(role.baseRole)}
                          </Badge>
                          <Badge
                            className={
                              role.isActive
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-red-200 bg-red-50 text-red-800"
                            }
                            variant="outline"
                          >
                            {role.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </div>
                        {role.description ? (
                          <p className="mt-1 text-sm text-slate-600">{role.description}</p>
                        ) : null}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {activeCapabilities.length > 0 ? activeCapabilities.map((capability) => (
                            <Badge
                              className="border-slate-200 bg-white text-slate-600"
                              key={capability}
                              variant="outline"
                            >
                              {capabilityTitles[capability]}
                            </Badge>
                          )) : (
                            <span className="text-xs text-slate-500">No admin capabilities</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="border-t border-slate-100 px-4 py-3">
                      <CustomRoleEditor role={role} />
                    </div>
                  </Card>
                );
              })}
              {customRoles.length === 0 ? (
                <SmartPromptBanner
                  description="Define a staff job title and grant only the module capabilities required for that role."
                  title="No custom roles have been created"
                />
              ) : null}
            </div>
          </div>
        </TabsContent>

        <TabsContent className="mt-4" value="create">
          <CreateAccountForm customRoles={customRoles} isSuperAdmin />
        </TabsContent>
      </Tabs>
    </div>
  );
}
