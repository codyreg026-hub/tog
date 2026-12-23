"use client";

import { RouteErrorView } from "@/components/errors/RouteErrorView";

export default function PortalError({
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
        { href: "/portal", label: "Return to Portal" },
        { href: "/", label: "Return to Storefront" },
      ]}
      reset={reset}
      title="The portal could not be loaded"
    />
  );
}
