export function epraLicenseDetails(value: string): string {
  return value.trim().replace(/^(?:EPRA\b\s*:?\s*)+/i, "").trim();
}
