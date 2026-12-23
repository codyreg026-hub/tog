import assert from "node:assert/strict";
import test from "node:test";
import {
  publicSurveyResponse,
  surveyMilestones,
  type PublicSurveyRecord,
} from "../lib/survey-tracking";
import { orderMilestones } from "../lib/order-tracking";

const createdAt = new Date("2026-01-01T08:00:00.000Z");
const updatedAt = new Date("2026-01-02T08:00:00.000Z");

test("survey milestones reflect assignment, field work, and completion", () => {
  const scheduled = surveyMilestones("SCHEDULED", "tech-1", createdAt, updatedAt);
  assert.equal(scheduled[1]?.label, "Technician assigned");
  assert.equal(scheduled[1]?.state, "COMPLETE");
  assert.equal(scheduled[2]?.label, "Site assessment in progress");
  assert.equal(scheduled[2]?.state, "UPCOMING");
  assert.equal(scheduled[3]?.label, "Survey completed");

  const assigned = surveyMilestones("ASSIGNED", null, createdAt, updatedAt);
  assert.equal(assigned[1]?.state, "COMPLETE");

  const inProgress = surveyMilestones("IN_PROGRESS", "tech-1", createdAt, updatedAt);
  assert.equal(inProgress[2]?.state, "CURRENT");
  assert.equal(inProgress[3]?.state, "UPCOMING");

  const completed = surveyMilestones("COMPLETED", "tech-1", createdAt, updatedAt);
  assert.equal(completed[2]?.state, "COMPLETE");
  assert.equal(completed[3]?.state, "COMPLETE");
  assert.equal(completed[3]?.date, updatedAt.toISOString());
});

test("survey and equipment-order milestones use distinct customer-facing labels", () => {
  const survey = surveyMilestones("IN_PROGRESS", "tech-1", createdAt, updatedAt);
  const order = orderMilestones("DISPATCHED", "MPESA", createdAt, updatedAt);

  assert.equal(survey[2]?.label, "Site assessment in progress");
  assert.equal(survey[3]?.label, "Survey completed");
  assert.equal(order[2]?.label, "Installation / delivery in progress");
  assert.equal(order[3]?.label, "Completed");
});

test("public survey response omits private notes, address, coordinates, and N/A warranty", () => {
  const survey: PublicSurveyRecord & {
    technicianNotes: string;
    propertyAddress: string;
    latitude: number;
    longitude: number;
  } = {
    bookingReference: "SUR-TEST-1",
    status: "COMPLETED",
    county: "Nairobi",
    townOrEstate: "Kilimani",
    preferredDate: createdAt,
    coordinateSource: "MAP_PIN_SELECTED",
    assignedTechnicianId: "tech-1",
    createdAt,
    updatedAt,
    customerCompletionSummary: "The site assessment is complete.",
    warrantyStatus: "NOT_APPLICABLE",
    technicianNotes: "Private inspection notes",
    propertyAddress: "Exact private street address",
    latitude: -1.2864,
    longitude: 36.8172,
  };

  const response = publicSurveyResponse(survey);
  assert.ok(response);
  assert.equal(response.status, "COMPLETED");
  assert.equal(response.completionSummary, "The site assessment is complete.");
  assert.equal(Object.hasOwn(response, "warrantyStatus"), false);

  const serialized = JSON.stringify(response);
  assert.equal(serialized.includes("Private inspection notes"), false);
  assert.equal(serialized.includes("Exact private street address"), false);
  assert.equal(serialized.includes("-1.2864"), false);
  assert.equal(serialized.includes("36.8172"), false);
  assert.equal(Object.hasOwn(response, "technicianNotes"), false);
  assert.equal(Object.hasOwn(response, "propertyAddress"), false);
  assert.equal(Object.hasOwn(response, "latitude"), false);
  assert.equal(Object.hasOwn(response, "longitude"), false);
});

test("public survey response includes explicit applicable warranty status only on completion", () => {
  const base: PublicSurveyRecord = {
    bookingReference: "SUR-TEST-2",
    status: "COMPLETED",
    county: "Kiambu",
    townOrEstate: "Ruiru",
    preferredDate: createdAt,
    coordinateSource: "GPS_DEVICE",
    assignedTechnicianId: "tech-2",
    createdAt,
    updatedAt,
    customerCompletionSummary: "Assessment complete.",
    warrantyStatus: "WARRANTY_REGISTERED",
  };

  assert.equal(
    publicSurveyResponse(base)?.warrantyStatus,
    "WARRANTY_REGISTERED",
  );
  assert.equal(
    Object.hasOwn(
      publicSurveyResponse({ ...base, status: "IN_PROGRESS" }) ?? {},
      "warrantyStatus",
    ),
    false,
  );
});
