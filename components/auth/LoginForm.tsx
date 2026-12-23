"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { hasMinRole, isUserRole } from "@/lib/roles";
import { z } from "zod";

const successfulSignInSchema = z
  .object({
    user: z
      .object({
        role: z.string(),
        isActive: z.boolean(),
      })
      .passthrough(),
  })
  .passthrough();
const signInErrorSchema = z
  .object({
    message: z.string().optional(),
    error: z.string().optional(),
  })
  .passthrough();

export function LoginForm({ companyName }: { companyName: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keepMeSignedIn, setKeepMeSignedIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          rememberMe: keepMeSignedIn,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const errorResult = signInErrorSchema.safeParse(payload);
        setErrorMessage(
          errorResult.success
            ? errorResult.data.message ??
                errorResult.data.error ??
                "Unable to sign in. Check your details."
            : "Unable to sign in. Check your details.",
        );
        return;
      }

      const result = successfulSignInSchema.safeParse(payload);
      if (
        !result.success ||
        !isUserRole(result.data.user.role) ||
        result.data.user.isActive !== true
      ) {
        await authClient.signOut();
        setErrorMessage("This account is inactive or is not configured correctly.");
        return;
      }

      router.replace(
        hasMinRole(result.data.user.role, "TECHNICIAN")
          ? "/admin"
          : "/dashboard/customer",
      );
      router.refresh();
    } catch {
      setErrorMessage("Unable to sign in right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Welcome back</CardTitle>
          <CardDescription>
            Sign in to manage your solar account or installation work.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-5" onSubmit={handleSubmit}>
            <div className="grid gap-2">
              <label className="text-sm font-medium" htmlFor="email">
                Email
              </label>
              <Input
                autoComplete="email"
                id="email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium" htmlFor="password">
                Password
              </label>
              <Input
                autoComplete="current-password"
                id="password"
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </div>
            <div className="-mt-2 grid gap-1">
              <Link
                className="w-fit text-sm font-medium text-foreground underline-offset-4 hover:underline"
                href="/forgot-password"
              >
                Forgot password?
              </Link>
              <p className="text-xs leading-5 text-muted-foreground">
                Password recovery is for customer accounts. Staff accounts are managed by a Super Admin.
              </p>
            </div>
            <label
              className="flex items-center gap-2 text-sm text-muted-foreground"
              htmlFor="keepMeSignedIn"
            >
              <input
                checked={keepMeSignedIn}
                className="size-4 rounded border-input accent-brand"
                id="keepMeSignedIn"
                name="rememberMe"
                onChange={(event) =>
                  setKeepMeSignedIn(event.currentTarget.checked)
                }
                type="checkbox"
              />
              Keep me signed in for 30 days
            </label>
            {errorMessage ? (
              <p className="text-sm text-destructive" role="alert">
                {errorMessage}
              </p>
            ) : null}
            <Button className="w-full" disabled={isSubmitting} type="submit">
              {isSubmitting ? "Signing in..." : "Sign in"}
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            New to {companyName}?{" "}
            <Link className="font-medium text-foreground underline-offset-4 hover:underline" href="/register">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
