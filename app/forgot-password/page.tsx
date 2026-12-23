import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage() {
  const settings = await getSiteSettingsOrDefault();
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-muted/40 px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Reset your password</CardTitle>
          <CardDescription>
            Enter your customer account email and we&apos;ll send a reset link if it is eligible.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ForgotPasswordForm />
          <p className="mt-6 border-t border-slate-200 pt-4 text-center text-xs leading-5 text-muted-foreground">
            Password recovery is for active customer accounts. Staff access is managed by a Super Admin for {settings.companyName}.
          </p>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Need help? Use the support details in the site footer.{" "}
            <Link className="underline underline-offset-4" href="/privacy">
              Privacy information
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
