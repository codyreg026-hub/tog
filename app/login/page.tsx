import { LoginForm } from "@/components/auth/LoginForm";
import { getSiteSettings } from "@/lib/site-settings";

export default async function LoginPage() {
  const settings = await getSiteSettings();
  return <LoginForm companyName={settings.companyName} />;
}
