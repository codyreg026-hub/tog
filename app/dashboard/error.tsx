"use client";

import { RouteErrorView } from "@/components/errors/RouteErrorView";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorView
      error={error}
      links={[
        { href: "/dashboard/customer", label: "Customer Dashboard" },
        { href: "/", label: "Return to Storefront" },
      ]}
      reset={reset}
      title="Your dashboard could not be loaded"
    />
  );
}
