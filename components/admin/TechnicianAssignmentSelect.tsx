"use client";

import { useEffect, useState } from "react";

type TechnicianOption = {
  id: string;
  name: string;
};

export function TechnicianAssignmentSelect({
  assignedTechnicianId,
  technicians,
}: {
  assignedTechnicianId: string | null;
  technicians: TechnicianOption[];
}) {
  const [selectedTechnicianId, setSelectedTechnicianId] = useState(
    assignedTechnicianId ?? "",
  );

  useEffect(() => {
    setSelectedTechnicianId(assignedTechnicianId ?? "");
  }, [assignedTechnicianId]);

  return (
    <select
      className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
      name="technicianId"
      onChange={(event) => setSelectedTechnicianId(event.currentTarget.value)}
      required
      value={selectedTechnicianId}
    >
      <option disabled value="">
        Select technician
      </option>
      {technicians.map((technician) => (
        <option key={technician.id} value={technician.id}>
          {technician.name}
        </option>
      ))}
    </select>
  );
}
