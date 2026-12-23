import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  getPromptBannerRole,
  type PromptBannerVariant,
} from "@/lib/prompt-ui";

const bannerStyles: Record<
  PromptBannerVariant,
  { className: string; icon: LucideIcon }
> = {
  default: {
    className: "border-sky-200 bg-sky-50 text-sky-950",
    icon: Info,
  },
  success: {
    className: "border-emerald-200 bg-emerald-50 text-emerald-950",
    icon: CheckCircle2,
  },
  warning: {
    className: "border-amber-200 bg-amber-50 text-amber-950",
    icon: AlertTriangle,
  },
  danger: {
    className: "border-red-200 bg-red-50 text-red-950",
    icon: AlertTriangle,
  },
};

export type PromptAction = {
  label: string;
  href: string;
  variant?: "default" | "outline";
};

export function SmartPromptBanner({
  title,
  description,
  variant = "default",
  icon: CustomIcon,
  primaryAction,
  secondaryAction,
  children,
  className = "",
}: {
  title: string;
  description?: ReactNode;
  variant?: PromptBannerVariant;
  icon?: LucideIcon;
  primaryAction?: PromptAction;
  secondaryAction?: PromptAction;
  children?: ReactNode;
  className?: string;
}) {
  const style = bannerStyles[variant];
  const Icon = CustomIcon ?? style.icon;

  return (
    <section
      aria-label={title}
      className={`rounded-xl border p-4 sm:p-5 ${style.className} ${className}`}
      role={getPromptBannerRole(variant)}
    >
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{title}</h2>
          {description ? (
            <div className="mt-1 text-sm leading-6 opacity-90">{description}</div>
          ) : null}
          {children ? <div className="mt-3">{children}</div> : null}
          {primaryAction || secondaryAction ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {primaryAction ? (
                <Button
                  asChild
                  className={
                    variant === "danger"
                      ? "bg-red-800 text-white hover:bg-red-900"
                      : "bg-emerald-800 text-white hover:bg-emerald-900"
                  }
                  size="sm"
                  variant={primaryAction.variant ?? "default"}
                >
                  <Link href={primaryAction.href}>{primaryAction.label}</Link>
                </Button>
              ) : null}
              {secondaryAction ? (
                <Button asChild size="sm" variant="outline">
                  <Link href={secondaryAction.href}>{secondaryAction.label}</Link>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
