"use client";

import { AdminActionForm } from "@/components/admin/AdminActionForm";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { recordGoLiveReadinessSignOffAction } from "@/app/admin/readiness/actions";
import { REQUIRED_READINESS_DRILLS } from "@/lib/go-live-readiness";

export function GoLiveSignOffForm() {
  return (
    <AdminActionForm
      action={recordGoLiveReadinessSignOffAction}
      className="gap-5"
      submitClassName="bg-emerald-700 text-white hover:bg-emerald-800"
      submitLabel="Record L4 go-live sign-off"
    >
      <Card className="border-emerald-200 bg-emerald-50/50">
        <CardHeader>
          <CardTitle className="text-lg">Passed tabletop drills</CardTitle>
          <p className="text-sm leading-6 text-slate-600">
            Confirm each staging or tabletop drill was completed successfully.
            Each confirmation is captured in the sign-off audit snapshot.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3">
          {REQUIRED_READINESS_DRILLS.map((drill) => (
            <label
              className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm"
              key={drill.id}
            >
              <input
                className="mt-1 size-4 shrink-0 accent-emerald-700"
                name="completedDrillIds"
                required
                type="checkbox"
                value={drill.id}
              />
              <span>
                <span className="font-semibold text-slate-900">
                  {drill.role}: {drill.title}
                </span>
                <span className="mt-1 block leading-5 text-slate-600">
                  {drill.objective}
                </span>
              </span>
            </label>
          ))}
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Sign-off notes and evidence references
            <textarea
              className="min-h-28 rounded-md border border-input bg-white px-3 py-2 text-sm"
              maxLength={2000}
              minLength={20}
              name="notes"
              placeholder="Record the staging date, evidence/ticket references, and any accepted follow-up actions."
              required
            />
          </label>
        </CardContent>
      </Card>
    </AdminActionForm>
  );
}
