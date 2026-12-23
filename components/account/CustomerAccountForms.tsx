"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  anonymizeOwnAccountAction,
  changeOwnPasswordAction,
  updateOwnProfileAction,
  type AccountActionState,
} from "@/app/account/actions";

const initialState: AccountActionState = { error: null, success: null };

function ActionMessage({ state }: { state: AccountActionState }) {
  if (state.error) {
    return (
      <p aria-live="polite" className="text-sm font-medium text-red-700" role="alert">
        {state.error}
      </p>
    );
  }
  if (state.success) {
    return (
      <p aria-live="polite" className="text-sm font-medium text-emerald-800" role="status">
        {state.success}
      </p>
    );
  }
  return null;
}

export function CustomerAccountForms({
  name,
  phone,
}: {
  name: string;
  phone: string | null;
}) {
  const [profileState, profileAction, profilePending] = useActionState(
    updateOwnProfileAction,
    initialState,
  );
  const [passwordState, passwordAction, passwordPending] = useActionState(
    changeOwnPasswordAction,
    initialState,
  );
  const [privacyState, privacyAction, privacyPending] = useActionState(
    anonymizeOwnAccountAction,
    initialState,
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-slate-950">Contact details</h2>
        <p className="mt-1 text-sm text-slate-600">
          Keep your name and Kenyan mobile number up to date for orders and survey visits.
        </p>
        <form action={profileAction} className="mt-5 grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium text-slate-800">
            Display name
            <Input
              autoComplete="name"
              defaultValue={name}
              maxLength={191}
              minLength={2}
              name="name"
              required
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-800">
            Kenyan phone number
            <Input
              autoComplete="tel"
              defaultValue={phone ?? ""}
              inputMode="tel"
              maxLength={13}
              name="phone"
              placeholder="254712345678"
              required
              type="tel"
            />
            <span className="text-xs font-normal text-slate-500">
              Enter 07…, 01…, or the international format. We save it as 2547… or 2541….
            </span>
          </label>
          <ActionMessage state={profileState} />
          <Button className="w-fit" disabled={profilePending} type="submit">
            {profilePending ? "Saving…" : "Save contact details"}
          </Button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-slate-950">Change password</h2>
        <p className="mt-1 text-sm text-slate-600">
          Enter your current password before choosing a new one.
        </p>
        <form action={passwordAction} className="mt-5 grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium text-slate-800">
            Current password
            <Input
              autoComplete="current-password"
              maxLength={128}
              name="currentPassword"
              required
              type="password"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-800">
            New password
            <Input
              autoComplete="new-password"
              maxLength={128}
              minLength={8}
              name="newPassword"
              required
              type="password"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-800">
            Confirm new password
            <Input
              autoComplete="new-password"
              maxLength={128}
              minLength={8}
              name="confirmPassword"
              required
              type="password"
            />
          </label>
          <ActionMessage state={passwordState} />
          <Button className="w-fit" disabled={passwordPending} type="submit">
            {passwordPending ? "Updating…" : "Change password"}
          </Button>
        </form>
      </section>

      <section className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
        <h2 className="text-lg font-semibold text-slate-950">Your personal data</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Download a copy of your account, orders, quotes, and survey information.
          You may also anonymize your account and linked contact/location details;
          financial totals, tax snapshots, payment references, equipment records,
          and required audit history are retained.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/api/account/data-export">Download my data (JSON)</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/api/account/data-export/csv">Download readable summary (CSV)</Link>
          </Button>
        </div>
        <form action={privacyAction} className="mt-5 grid gap-3 border-t border-amber-100 pt-4">
          <label className="flex items-start gap-3 text-sm leading-6 text-slate-700">
            <input
              className="mt-1 size-4 accent-amber-700"
              name="confirmAnonymization"
              required
              type="checkbox"
              value="true"
            />
            <span>
              I understand this deactivates my account and removes or anonymizes
              my contact and site-location details. I will be signed out and
              cannot reverse this action.
            </span>
          </label>
          {privacyState.error ? (
            <p aria-live="polite" className="text-sm font-medium text-red-700" role="alert">
              {privacyState.error}
            </p>
          ) : null}
          <Button
            className="w-fit"
            disabled={privacyPending}
            type="submit"
            variant="destructive"
          >
            {privacyPending ? "Anonymizing account..." : "Anonymize my account"}
          </Button>
        </form>
      </section>
    </div>
  );
}
