"use client";

import { RouteErrorView } from "@/components/errors/RouteErrorView";

export default function Error({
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
        { href: "/", label: "Home" },
        { href: "/track", label: "Track Order or Survey" },
      ]}
      reset={reset}
      title="This page could not be loaded"
    />
  );
}
