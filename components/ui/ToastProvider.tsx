"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import {
  appendToast,
  removeToast,
  type ToastKind,
} from "@/lib/prompt-ui";

type ToastInput = {
  kind: ToastKind;
  title: string;
  description?: string;
  durationMs?: number;
};

type ToastItem = ToastInput & { id: string };
type ToastContextValue = { notify: (input: ToastInput) => void };

const ToastContext = createContext<ToastContextValue | null>(null);

const toastStyles: Record<
  ToastKind,
  { className: string; icon: typeof Info; role: "status" | "alert" }
> = {
  success: {
    className: "border-emerald-200 bg-white text-emerald-950",
    icon: CheckCircle2,
    role: "status",
  },
  warning: {
    className: "border-amber-200 bg-white text-amber-950",
    icon: TriangleAlert,
    role: "alert",
  },
  error: {
    className: "border-red-200 bg-white text-red-950",
    icon: AlertCircle,
    role: "alert",
  },
  info: {
    className: "border-sky-200 bg-white text-sky-950",
    icon: Info,
    role: "status",
  },
};

function ToastCard({
  toast,
  dismiss,
}: {
  toast: ToastItem;
  dismiss: (id: string) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(
      () => dismiss(toast.id),
      toast.durationMs ?? 5000,
    );
    return () => window.clearTimeout(timer);
  }, [dismiss, toast.durationMs, toast.id]);

  const style = toastStyles[toast.kind];
  const Icon = style.icon;

  return (
    <li
      aria-live={toast.kind === "error" || toast.kind === "warning" ? "assertive" : "polite"}
      className={`grid grid-cols-[auto_1fr_auto] items-start gap-3 rounded-xl border p-4 shadow-lg ${style.className}`}
      role={style.role}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div>
        <p className="font-semibold">{toast.title}</p>
        {toast.description ? (
          <p className="mt-1 text-sm leading-5 opacity-80">{toast.description}</p>
        ) : null}
      </div>
      <button
        aria-label="Dismiss notification"
        className="rounded p-1 opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        onClick={() => dismiss(toast.id)}
        type="button"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => removeToast(current, id));
  }, []);

  const notify = useCallback((input: ToastInput) => {
    nextId.current += 1;
    const item: ToastItem = { ...input, id: `olivian-toast-${nextId.current}` };
    setToasts((current) => appendToast(current, item));
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-end p-4 sm:p-6">
        <ol
          aria-label="Notifications"
          className="pointer-events-auto grid w-full max-w-sm gap-3"
        >
          {toasts.map((toast) => (
            <ToastCard dismiss={dismiss} key={toast.id} toast={toast} />
          ))}
        </ol>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) {
    throw new Error("useToast must be used within ToastProvider.");
  }
  return value;
}
