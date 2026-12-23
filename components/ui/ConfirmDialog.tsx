"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, CircleHelp, ShieldAlert } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  isConfirmDialogReady,
  type ConfirmDialogValues,
} from "@/lib/prompt-ui";

export type ConfirmDialogField = {
  name: string;
  label: string;
  placeholder?: string;
  type?: "text" | "url" | "email";
  required?: boolean;
  defaultValue?: string;
};

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  variant = "default",
  details = [],
  fields = [],
  confirmationText,
  confirmationLabel,
  reasonLabel,
  reasonRequired = false,
  pending = false,
  validationError,
  confirmLabel = "Continue",
  cancelLabel = "Cancel",
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  variant?: "default" | "warning" | "danger";
  details?: readonly { label: string; value: string }[];
  fields?: readonly ConfirmDialogField[];
  confirmationText?: string;
  confirmationLabel?: string;
  reasonLabel?: string;
  reasonRequired?: boolean;
  pending?: boolean;
  validationError?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: (
    values: ConfirmDialogValues,
  ) => boolean | void | Promise<boolean | void>;
}) {
  const [values, setValues] = useState<ConfirmDialogValues>({
    fields: {},
    confirmationText: "",
    reason: "",
  });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;

  useEffect(() => {
    if (open) {
      setValues({
        fields: Object.fromEntries(
          fieldsRef.current.map((field) => [
            field.name,
            field.defaultValue ?? "",
          ]),
        ),
        confirmationText: "",
        reason: "",
      });
      setError("");
      setIsSubmitting(false);
    }
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || isSubmitting) return;
    const isReady = isConfirmDialogReady({
      values,
      confirmationText,
      requiredFields: fieldsRef.current
        .filter((field) => field.required)
        .map((field) => field.name),
      reasonRequired,
    });
    if (!isReady) {
      setError(
        confirmationText &&
          values.confirmationText.trim() !== confirmationText
          ? `Type "${confirmationText}" to continue.`
          : reasonRequired && !values.reason.trim()
            ? "Enter a reason to continue."
            : "Complete the required fields to continue.",
      );
      return;
    }
    setIsSubmitting(true);
    setError("");
    try {
      const result = await onConfirm(values);
      if (result !== false) onOpenChange(false);
    } catch {
      setError("The action could not be completed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const Icon =
    variant === "danger"
      ? ShieldAlert
      : variant === "warning"
        ? AlertTriangle
        : CircleHelp;
  const accent =
    variant === "danger"
      ? "bg-red-50 text-red-700"
      : variant === "warning"
        ? "bg-amber-50 text-amber-800"
        : "bg-emerald-50 text-emerald-800";
  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && (pending || isSubmitting)) return;
    onOpenChange(nextOpen);
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent className="border-slate-200 p-0 sm:max-w-lg">
        <form className="grid gap-5 p-6" onSubmit={submit}>
          <DialogHeader className="text-left">
            <div className="flex items-start gap-3">
              <span className={`rounded-full p-2 ${accent}`}>
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <div className="grid gap-2">
                <DialogTitle className="text-slate-950">{title}</DialogTitle>
                <DialogDescription className="leading-6">
                  {description}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {details.length ? (
            <dl className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              {details.map((detail) => (
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3" key={detail.label}>
                  <dt className="text-slate-600">{detail.label}</dt>
                  <dd className="break-all text-right font-semibold text-slate-900">
                    {detail.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          {fields.map((field) => (
            <label className="grid gap-1.5 text-sm font-medium text-slate-700" key={field.name}>
              {field.label}
              <input
                autoComplete="off"
                className="h-10 rounded-md border border-slate-300 bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    fields: {
                      ...current.fields,
                      [field.name]: event.currentTarget.value,
                    },
                  }))
                }
                placeholder={field.placeholder}
                required={field.required}
                type={field.type ?? "text"}
                value={values.fields[field.name] ?? ""}
              />
            </label>
          ))}

          {confirmationText ? (
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              {confirmationLabel ?? `Type ${confirmationText} to confirm`}
              <input
                autoComplete="off"
                className="h-10 rounded-md border border-slate-300 bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    confirmationText: event.currentTarget.value,
                  }))
                }
                value={values.confirmationText}
              />
            </label>
          ) : null}

          {reasonLabel ? (
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              {reasonLabel}
              <textarea
                className="min-h-24 rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    reason: event.currentTarget.value,
                  }))
                }
                required={reasonRequired}
                value={values.reason}
              />
            </label>
          ) : null}

          {validationError || error ? (
            <p className="text-sm font-medium text-red-700" role="alert">
              {validationError || error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              disabled={pending || isSubmitting}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {cancelLabel}
            </Button>
            <Button
              className={
                variant === "danger"
                  ? "bg-red-700 text-white hover:bg-red-800"
                  : variant === "warning"
                    ? "bg-amber-700 text-white hover:bg-amber-800"
                    : "bg-emerald-700 text-white hover:bg-emerald-800"
              }
              disabled={pending || isSubmitting}
              type="submit"
            >
              {pending || isSubmitting ? "Please wait..." : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
