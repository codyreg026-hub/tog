import type { UserRole } from "@/lib/roles";

export type CommercialIdentityFields = {
  companyKraPin: string | null;
  headOfficeAddress: string;
  epraLicenseNumber: string;
  salesPhone: string;
  supportPhone: string;
  supportEmail: string;
  mpesaPaybillOrTill: string;
};

export type TaxConfigurationFields = {
  vatEnabled: boolean;
  pricesIncludeVat: boolean;
  standardVatRateBps: number;
};

export function canUpdateCommercialIdentity(
  actorRole: UserRole,
  current: CommercialIdentityFields | null,
  next: CommercialIdentityFields,
): boolean {
  if (actorRole === "SUPER_ADMIN") {
    return true;
  }
  if (!current) {
    return false;
  }

  return (
    (current.companyKraPin || null) === (next.companyKraPin || null) &&
    current.headOfficeAddress.trim() === next.headOfficeAddress.trim() &&
    current.epraLicenseNumber.trim() === next.epraLicenseNumber.trim() &&
    current.salesPhone.trim() === next.salesPhone.trim() &&
    current.supportPhone.trim() === next.supportPhone.trim() &&
    current.supportEmail.trim() === next.supportEmail.trim() &&
    current.mpesaPaybillOrTill.trim() === next.mpesaPaybillOrTill.trim()
  );
}

export function canUpdateTaxConfiguration(
  actorRole: UserRole,
  current: TaxConfigurationFields | null,
  next: TaxConfigurationFields,
): boolean {
  return (
    actorRole === "SUPER_ADMIN" ||
    (current !== null &&
      current.vatEnabled === next.vatEnabled &&
      current.pricesIncludeVat === next.pricesIncludeVat &&
      current.standardVatRateBps === next.standardVatRateBps)
  );
}
