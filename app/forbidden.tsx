import { AccessDeniedView } from "@/components/errors/AccessDeniedView";
import { getSiteSettingsOrDefault } from "@/lib/site-settings";

export default async function Forbidden() {
  const settings = await getSiteSettingsOrDefault();
  return <AccessDeniedView settings={settings} />;
}
