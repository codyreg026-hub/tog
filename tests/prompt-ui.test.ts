import assert from "node:assert/strict";
import test from "node:test";
import {
  appendToast,
  getPromptBannerRole,
  isConfirmDialogReady,
  removeToast,
  type ConfirmDialogValues,
} from "../lib/prompt-ui";

const emptyValues: ConfirmDialogValues = {
  fields: {},
  confirmationText: "",
  reason: "",
};

test("confirmation requires exact confirmation text and required inputs", () => {
  assert.equal(
    isConfirmDialogReady({
      values: { ...emptyValues, confirmationText: "delete" },
      confirmationText: "DELETE",
    }),
    false,
  );
  assert.equal(
    isConfirmDialogReady({
      values: {
        ...emptyValues,
        confirmationText: "DELETE",
        fields: { url: "https://example.com" },
      },
      confirmationText: "DELETE",
      requiredFields: ["url"],
    }),
    true,
  );
});

test("required reason and fields gate confirmation without inspecting field semantics", () => {
  assert.equal(
    isConfirmDialogReady({
      values: emptyValues,
      requiredFields: ["label"],
      reasonRequired: true,
    }),
    false,
  );
  assert.equal(
    isConfirmDialogReady({
      values: {
        ...emptyValues,
        fields: { label: "Solar calculator" },
        reason: "Customer requested this change",
      },
      requiredFields: ["label"],
      reasonRequired: true,
    }),
    true,
  );
});

test("banner urgency maps to accessible status roles", () => {
  assert.equal(getPromptBannerRole("default"), "status");
  assert.equal(getPromptBannerRole("success"), "status");
  assert.equal(getPromptBannerRole("warning"), "status");
  assert.equal(getPromptBannerRole("danger"), "alert");
});

test("toast state appends within a bounded queue and dismisses by id", () => {
  const queue = appendToast(
    [{ id: "one" }, { id: "two" }],
    { id: "three" },
    2,
  );
  assert.deepEqual(queue, [{ id: "two" }, { id: "three" }]);
  assert.deepEqual(removeToast(queue, "two"), [{ id: "three" }]);
});
