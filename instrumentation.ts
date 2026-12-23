import { assertProductionConfiguration } from "@/lib/production-config";

export function register(): void {
  if (process.env.NODE_ENV === "production") {
    assertProductionConfiguration();
  }
}
