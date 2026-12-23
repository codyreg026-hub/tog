import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SiteSettingsData } from "@/lib/site-settings";

export function AccessDeniedView({
  settings,
}: {
  settings: SiteSettingsData;
}) {
  return (
    <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 px-4 py-12">
      <Card className="w-full max-w-2xl border-brand-border bg-white shadow-sm">
        <CardHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-amber-50 text-amber-800">
            <ShieldAlert aria-hidden="true" className="size-5" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-800">
            403 · Access restricted
          </p>
          <CardTitle className="text-2xl text-slate-950">
            This page is not available to your account
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-6 text-slate-600">
            Your account may not have the role needed to view this page. If you
            believe you should have access, sign in with the correct account or
            contact {settings.companyName} for help.
          </p>
          {settings.supportPhone || settings.supportEmail ? (
            <div className="mt-4 space-y-1 text-sm text-slate-600">
              {settings.supportPhone ? <p>{settings.supportPhone}</p> : null}
              {settings.supportEmail ? <p>{settings.supportEmail}</p> : null}
            </div>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/portal">Return to Portal</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/account">Account</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/login">Sign In</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
