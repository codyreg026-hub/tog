import assert from "node:assert/strict";
import test from "node:test";
import { epraLicenseDetails } from "../lib/commercial-identity";
import { createReceiptNumber } from "../lib/receipt-number";
import {
  canUpdateCommercialIdentity,
  canUpdateTaxConfiguration,
} from "../lib/site-settings-permissions";

const currentIdentity = {
  companyKraPin: null,
  headOfficeAddress: "",
  epraLicenseNumber: "",
  salesPhone: "",
  supportPhone: "",
  supportEmail: "info@olivian.co.ke",
  mpesaPaybillOrTill: "",
};

test("EPRA license display strips an existing prefix", () => {
  assert.equal(epraLicenseDetails("EPRA: Class T2"), "Class T2");
  assert.equal(epraLicenseDetails("EPRA: EPRA Class T2"), "Class T2");
  assert.equal(epraLicenseDetails(" class T2 "), "class T2");
  assert.equal(epraLicenseDetails(""), "");
});

test("receipt number is deterministic and distinct from the M-Pesa code", () => {
  assert.equal(
    createReceiptNumber("ORD-ABC123", new Date("2026-06-15T10:00:00.000Z")),
    "RCP-2026-ORD-ABC123",
  );
});

test("commercial identity changes are restricted to Super Admin", () => {
  assert.equal(
    canUpdateCommercialIdentity("OPERATIONS_MANAGER", currentIdentity, {
      ...currentIdentity,
      supportEmail: "accounts@olivian.co.ke",
    }),
    false,
  );
  assert.equal(
    canUpdateCommercialIdentity("OPERATIONS_MANAGER", currentIdentity, {
      ...currentIdentity,
    }),
    true,
  );
  assert.equal(
    canUpdateCommercialIdentity("SUPER_ADMIN", currentIdentity, {
      ...currentIdentity,
      supportEmail: "accounts@olivian.co.ke",
    }),
    true,
  );
});

test("VAT configuration changes are restricted to Super Admin", () => {
  const current = {
    vatEnabled: false,
    pricesIncludeVat: true,
    standardVatRateBps: 1600,
  };
  assert.equal(
    canUpdateTaxConfiguration("OPERATIONS_MANAGER", current, {
      ...current,
      vatEnabled: true,
    }),
    false,
  );
  assert.equal(
    canUpdateTaxConfiguration("OPERATIONS_MANAGER", current, current),
    true,
  );
  assert.equal(
    canUpdateTaxConfiguration("SUPER_ADMIN", current, {
      ...current,
      standardVatRateBps: 1750,
    }),
    true,
  );
});
