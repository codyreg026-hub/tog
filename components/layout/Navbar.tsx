import { getCurrentUser } from "@/lib/auth";
import { isUserRole, type UserRole } from "@/lib/roles";
import { NavbarClient } from "@/components/layout/NavbarClient";
import { SessionSlidingRenewal } from "@/components/layout/SessionSlidingRenewal";
import type { SiteSettingsData } from "@/lib/site-settings";

async function getNavbarSession(): Promise<{
  role: UserRole | null;
  renewSessionCookie: boolean;
}> {
  const currentUser = await getCurrentUser();
  return {
    role:
      currentUser?.user.isActive && isUserRole(currentUser.user.role)
        ? currentUser.user.role
        : null,
    renewSessionCookie: currentUser?.sessionRenewed ?? false,
  };
}

export async function Navbar({ settings }: { settings: SiteSettingsData }) {
  const session = await getNavbarSession();

  return (
    <>
      <NavbarClient role={session.role} settings={settings} />
      <SessionSlidingRenewal shouldRenew={session.renewSessionCookie} />
    </>
  );
}
