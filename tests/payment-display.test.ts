import assert from "node:assert/strict";
import test from "node:test";
import { getConfiguredPaymentDetails } from "../lib/payment-display";

const emptySettings = {
  mpesaPaybillOrTill: "",
  mpesaPaymentInstructions: "",
  cashPaymentInstructions: "",
};

test("unconfigured payment details are omitted", () => {
  assert.equal(getConfiguredPaymentDetails(emptySettings, "MPESA"), null);
  assert.equal(getConfiguredPaymentDetails(emptySettings, "CASH"), null);
});

test("payment details include only configured fields for the selected method", () => {
  assert.deepEqual(
    getConfiguredPaymentDetails(
      {
        mpesaPaybillOrTill: "  Paybill 400200  ",
        mpesaPaymentInstructions: "  Use your quote number as reference. ",
        cashPaymentInstructions: "Pay at the office.",
      },
      "MPESA",
    ),
    {
      method: "MPESA",
      destination: "Paybill 400200",
      instructions: "Use your quote number as reference.",
    },
  );
  assert.deepEqual(
    getConfiguredPaymentDetails(
      {
        ...emptySettings,
        cashPaymentInstructions: "Pay at the office.",
      },
      "CASH",
    ),
    {
      method: "CASH",
      destination: null,
      instructions: "Pay at the office.",
    },
  );
});
