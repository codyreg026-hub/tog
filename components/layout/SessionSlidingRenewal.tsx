"use client";

import { useEffect } from "react";

export function SessionSlidingRenewal({
  shouldRenew,
}: {
  shouldRenew: boolean;
}) {
  useEffect(() => {
    if (!shouldRenew) {
      return;
    }

    void fetch("/api/auth/renew", { method: "POST" }).then((response) => {
      if (!response.ok) {
        console.error("Could not renew the active sign-in cookie.");
      }
    }).catch(() => {
      console.error("Could not renew the active sign-in cookie.");
    });
  }, [shouldRenew]);

  return null;
}
