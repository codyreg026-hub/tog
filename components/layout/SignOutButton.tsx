"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/ToastProvider";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut() {
    setIsSigningOut(true);

    try {
      const { error } = await authClient.signOut();
      if (error) {
        notify({ kind: "error", title: "Unable to sign out. Please try again." });
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      notify({ kind: "error", title: "Unable to sign out. Please try again." });
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <Button
      className={cn(compact && "w-full justify-start", className)}
      disabled={isSigningOut}
      onClick={signOut}
      size="sm"
      type="button"
      variant="ghost"
    >
      {isSigningOut ? "Signing out..." : "Sign Out"}
    </Button>
  );
}
