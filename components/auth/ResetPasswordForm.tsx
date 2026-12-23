"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const responseSchema = z.object({
  message: z.string().optional(),
  error: z.string().optional(),
});

export function ResetPasswordForm({ token }: { token: string }) {
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);
    const formData = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          newPassword: formData.get("newPassword"),
          confirmPassword: formData.get("confirmPassword"),
        }),
      });
      const payload: unknown = await response.json();
      const parsed = responseSchema.safeParse(payload);
      if (!response.ok) {
        setErrorMessage(
          parsed.success
            ? parsed.data.error ?? "The reset could not be completed. Request a new link."
            : "The reset could not be completed. Request a new link.",
        );
        return;
      }
      setIsComplete(true);
    } catch {
      setErrorMessage("Password reset is temporarily unavailable. Please try again later.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!token) {
    return (
      <div className="grid gap-4 text-center">
        <p className="text-sm text-destructive">
          This reset link is incomplete. Request a new one to continue.
        </p>
        <Link className="text-sm font-semibold text-foreground underline-offset-4 hover:underline" href="/forgot-password">
          Request another reset link
        </Link>
      </div>
    );
  }

  if (isComplete) {
    return (
      <div className="grid gap-4 text-center">
        <p className="text-sm text-emerald-800" role="status">
          Your password has been updated. Sign in with your new password.
        </p>
        <Link className="text-sm font-semibold text-foreground underline-offset-4 hover:underline" href="/login">
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <>
      <form className="grid gap-4" onSubmit={submit}>
        <label className="grid gap-2 text-sm font-medium" htmlFor="new-password">
          New password
          <Input
            autoComplete="new-password"
            id="new-password"
            maxLength={128}
            minLength={8}
            name="newPassword"
            required
            type="password"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium" htmlFor="confirm-password">
          Confirm new password
          <Input
            autoComplete="new-password"
            id="confirm-password"
            maxLength={128}
            minLength={8}
            name="confirmPassword"
            required
            type="password"
          />
        </label>
        {errorMessage ? (
          <p aria-live="polite" className="text-sm text-destructive" role="alert">
            {errorMessage}
          </p>
        ) : null}
        <Button className="w-full" disabled={isSubmitting} type="submit">
          {isSubmitting ? "Updating password..." : "Set new password"}
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        <Link className="font-medium text-foreground underline-offset-4 hover:underline" href="/login">
          Return to sign in
        </Link>
      </p>
    </>
  );
}
