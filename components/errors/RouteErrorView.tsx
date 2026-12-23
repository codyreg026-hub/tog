"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSafeErrorDigest } from "@/components/errors/error-utils";

type RecoveryLink = {
  href: string;
  label: string;
};

export function RouteErrorView({
  error,
  reset,
  title,
  links,
}: {
  error: unknown;
  reset: () => void;
  title: string;
  links: RecoveryLink[];
}) {
  const digest = getSafeErrorDigest(error);

  return (
    <main className="flex min-h-[55vh] items-center justify-center bg-slate-50 px-4 py-12">
      <Card className="w-full max-w-xl border-brand-border bg-white shadow-sm">
        <CardHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
            <AlertTriangle aria-hidden="true" className="size-5" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-ink">
            Page unavailable
          </p>
          <CardTitle className="text-2xl text-slate-950">{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-6 text-slate-600">
            Something went wrong while loading this page. Try again, or use one
            of the links below to continue.
          </p>
          {digest ? (
            <p className="mt-4 rounded-md bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500">
              Reference: {digest}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={reset} type="button">
              Try Again
            </Button>
            {links.map((link) => (
              <Button asChild key={link.href} variant="outline">
                <Link href={link.href}>{link.label}</Link>
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
