"use client";

import { useActionState, useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/ToastProvider";
import type { AdminActionState } from "@/app/admin/actions";

type AdminServerAction = (
  state: AdminActionState,
  formData: FormData,
) => Promise<AdminActionState>;

export function AdminActionForm({
  action,
  children,
  submitLabel,
  className = "",
  submitClassName = "",
}: {
  action: AdminServerAction;
  children: ReactNode;
  submitLabel: string;
  className?: string;
  submitClassName?: string;
}) {
  const [state, formAction, isPending] = useActionState(action, {
    error: null,
    success: null,
  });
  const { notify } = useToast();

  useEffect(() => {
    if (state.error) {
      notify({ kind: "error", title: "Could not save changes", description: state.error });
    } else if (state.success) {
      notify({ kind: "success", title: state.success });
    }
  }, [notify, state.error, state.success]);

  return (
    <form action={formAction} className={`grid gap-2 ${className}`}>
      {children}
      {state.error ? (
        <p aria-live="polite" className="text-xs font-medium text-red-700" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p aria-live="polite" className="text-xs font-medium text-emerald-700" role="status">
          {state.success}
        </p>
      ) : null}
      <Button className={`w-full sm:w-fit ${submitClassName}`} disabled={isPending} size="sm" type="submit">
        {isPending ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}
