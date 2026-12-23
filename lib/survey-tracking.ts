export type PublicSurveyStatus =
  | "REQUESTED"
  | "SCHEDULED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export type PublicSurveyMilestone = {
  label: string;
  state: "COMPLETE" | "CURRENT" | "UPCOMING";
  date: string | null;
};

export type PublicSurveyRecord = {
  bookingReference: string;
  status: string;
  county: string;
  townOrEstate: string;
  preferredDate: Date;
  coordinateSource: string;
  assignedTechnicianId: string | null;
  createdAt: Date;
  updatedAt: Date;
  customerCompletionSummary: string | null;
  warrantyStatus: string | null;
};

export function publicSurveyStatus(
  status: string,
): PublicSurveyStatus | null {
  switch (status) {
    case "REQUESTED":
    case "SCHEDULED":
    case "IN_PROGRESS":
    case "COMPLETED":
    case "CANCELLED":
      return status;
    case "ASSIGNED":
      return "SCHEDULED";
    default:
      return null;
  }
}

export function surveyMilestones(
  status: string,
  assignedTechnicianId: string | null,
  createdAt: Date,
  updatedAt: Date,
): PublicSurveyMilestone[] {
  const assigned =
    assignedTechnicianId !== null ||
    ["ASSIGNED", "IN_PROGRESS", "COMPLETED"].includes(status);
  const completed = status === "COMPLETED";
  const cancelled = status === "CANCELLED";

  return [
    {
      label: "Survey requested",
      state: "COMPLETE",
      date: createdAt.toISOString(),
    },
    {
      label: cancelled
        ? "Survey cancelled"
        : assigned
          ? "Technician assigned"
          : "Technician assignment",
      state: cancelled || assigned ? "COMPLETE" : "CURRENT",
      date: null,
    },
    {
      label: "Site assessment in progress",
      state: completed
        ? "COMPLETE"
        : status === "IN_PROGRESS"
          ? "CURRENT"
          : "UPCOMING",
      date: null,
    },
    {
      label: "Survey completed",
      state: completed ? "COMPLETE" : "UPCOMING",
      date: completed ? updatedAt.toISOString() : null,
    },
  ];
}

export function publicSurveyResponse(survey: PublicSurveyRecord) {
  const status = publicSurveyStatus(survey.status);
  if (!status) {
    return null;
  }

  return {
    type: "SURVEY" as const,
    reference: survey.bookingReference,
    status,
    county: survey.county,
    townOrEstate: survey.townOrEstate,
    preferredDate: survey.preferredDate.toISOString().slice(0, 10),
    coordinateVerification: survey.coordinateSource,
    milestones: surveyMilestones(
      survey.status,
      survey.assignedTechnicianId,
      survey.createdAt,
      survey.updatedAt,
    ),
    ...(status === "COMPLETED"
      ? {
          completionSummary: survey.customerCompletionSummary,
          ...(survey.warrantyStatus &&
          survey.warrantyStatus !== "NOT_APPLICABLE"
            ? { warrantyStatus: survey.warrantyStatus }
            : {}),
        }
      : {}),
  };
}
