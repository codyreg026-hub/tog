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

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload: unknown = await response.json();
      const parsed = responseSchema.safeParse(payload);
      if (!response.ok) {
        setErrorMessage(
          parsed.success
            ? parsed.data.error ?? "The request could not be completed. Try again."
            : "The request could not be completed. Try again.",
        );
        return;
      }

      setMessage(
        parsed.success
          ? parsed.data.message ?? "If an active customer account matches that email, password reset instructions will be sent."
          : "If an active customer account matches that email, password reset instructions will be sent.",
      );
    } catch {
      setErrorMessage("Password reset is temporarily unavailable. Please try again later.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <form className="grid gap-4" onSubmit={submit}>
        <label className="grid gap-2 text-sm font-medium" htmlFor="reset-email">
          Email address
          <Input
            autoComplete="email"
            id="reset-email"
            maxLength={191}
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </label>
        {errorMessage ? (
          <p aria-live="polite" className="text-sm text-destructive" role="alert">
            {errorMessage}
          </p>
        ) : null}
        {message ? (
          <p aria-live="polite" className="text-sm text-emerald-800" role="status">
            {message}
          </p>
        ) : null}
        <Button className="w-full" disabled={isSubmitting} type="submit">
          {isSubmitting ? "Sending request..." : "Send reset instructions"}
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        Remembered your password?{" "}
        <Link className="font-medium text-foreground underline-offset-4 hover:underline" href="/login">
          Sign in
        </Link>
      </p>
    </>
  );
}
