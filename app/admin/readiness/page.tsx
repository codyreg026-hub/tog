import Link from "next/link";
import { CheckCircle2, CircleAlert, ClipboardCheck } from "lucide-react";
import { GoLiveSignOffForm } from "@/components/admin/GoLiveSignOffForm";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { getGoLiveReadinessData } from "@/lib/go-live-readiness-data";
import { REQUIRED_READINESS_DRILLS } from "@/lib/go-live-readiness";
import { requirePageRoleLevel } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function AdminReadinessPage() {
  const actor = await requirePageRoleLevel("OPERATIONS_MANAGER");
  const [readiness, latestSignOff] = await Promise.all([
    getGoLiveReadinessData(prisma),
    prisma.adminAuditLog.findFirst({
      where: {
        action: "GO_LIVE_READINESS_SIGNED_OFF",
        targetEntity: "GoLiveReadiness",
        targetId: "production",
      },
      orderBy: { createdAt: "desc" },
      select: {
        createdAt: true,
        metadata: true,
        actor: { select: { name: true } },
      },
    }),
  ]);
  const allChecksPassed = readiness.checks.every((item) => item.passed);
  const latestSignOffNotes =
    latestSignOff?.metadata &&
    typeof latestSignOff.metadata === "object" &&
    !Array.isArray(latestSignOff.metadata) &&
    "notes" in latestSignOff.metadata &&
    typeof latestSignOff.metadata.notes === "string"
      ? latestSignOff.metadata.notes
      : null;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
          L3 / L4 operational control
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
          Operational Drills &amp; Go-Live Readiness
        </h1>
        <p className="mt-2 max-w-3xl leading-6 text-slate-600">
          Live configuration checks and role-based tabletop drills. L4 sign-off
          rechecks the database state and records a timestamped checklist
          snapshot in the AdminAuditLog.
        </p>
      </div>

      <section aria-labelledby="readiness-checks" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-950" id="readiness-checks">
              Live system checks
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Evaluated {new Date(readiness.checkedAt).toLocaleString("en-KE", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Africa/Nairobi",
              })} EAT. Refresh to run them again.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              allChecksPassed
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {allChecksPassed ? "All checks passed" : "Action required"}
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {readiness.checks.map((item) => {
            const Icon = item.passed ? CheckCircle2 : CircleAlert;
            return (
              <Card className="border-slate-200 bg-white" key={item.id}>
                <CardHeader className="flex-row items-start justify-between gap-3">
                  <CardTitle className="text-base">{item.label}</CardTitle>
                  <Icon
                    aria-label={item.passed ? "Passed" : "Action required"}
                    className={`size-5 shrink-0 ${
                      item.passed ? "text-emerald-700" : "text-amber-600"
                    }`}
                  />
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-6 text-slate-600">{item.detail}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="operational-drills" className="mt-9">
        <h2 className="text-xl font-bold text-slate-950" id="operational-drills">
          Required staging / tabletop scenarios
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Run every scenario with the named role present. These confirmations
          are not production payment simulations; use staging for any live
          checkout or provider interaction.
        </p>
        <div className="mt-4 grid gap-3">
          {REQUIRED_READINESS_DRILLS.map((drill) => (
            <article
              className="rounded-xl border border-slate-200 bg-white p-4"
              key={drill.id}
            >
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                {drill.role}
              </p>
              <h3 className="mt-1 font-semibold text-slate-950">{drill.title}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                {drill.objective}
              </p>
            </article>
          ))}
        </div>
      </section>

      {latestSignOff ? (
        <Card className="mt-9 border-slate-200 bg-slate-50">
          <CardHeader>
            <CardTitle className="text-base">Latest recorded sign-off</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-6 text-slate-700">
            <p>
              {latestSignOff.actor.name} ·{" "}
              {new Date(latestSignOff.createdAt).toLocaleString("en-KE", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Africa/Nairobi",
              })}{" "}
              EAT
            </p>
            {latestSignOffNotes ? (
              <p className="mt-2 whitespace-pre-wrap">{latestSignOffNotes}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {actor.role === "SUPER_ADMIN" && allChecksPassed ? (
        <section aria-labelledby="signoff" className="mt-9">
          <div className="mb-4">
            <h2 className="text-xl font-bold text-slate-950" id="signoff">
              L4 go-live sign-off
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              The server reruns live checks and refuses sign-off if any check has
              changed or a required drill is omitted.
            </p>
          </div>
          <GoLiveSignOffForm />
        </section>
      ) : actor.role === "SUPER_ADMIN" ? (
        <Card className="mt-9 border-amber-200 bg-amber-50">
          <CardHeader className="flex-row items-center gap-3">
            <CircleAlert aria-hidden="true" className="size-5 text-amber-700" />
            <CardTitle className="text-base text-amber-950">
              Sign-off is blocked until every live check passes.
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Link
              className="inline-flex items-center gap-2 text-sm font-semibold text-amber-900 underline underline-offset-4"
              href="/admin/settings"
            >
              Review Site Settings
              <ClipboardCheck aria-hidden="true" className="size-4" />
            </Link>
          </CardContent>
        </Card>
      ) : (
        <p className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          Only an L4 Super Admin can record the final go-live sign-off.
        </p>
      )}
    </div>
  );
}
