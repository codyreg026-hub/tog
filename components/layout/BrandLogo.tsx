"use client";

import { useEffect, useState } from "react";

export function BrandLogo({
  logoUrl,
  companyName,
  logoSubtext,
  tone = "light",
  compact = false,
}: {
  logoUrl: string | null;
  companyName: string;
  logoSubtext?: string;
  tone?: "light" | "dark";
  compact?: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [logoUrl]);

  const logoClass = compact ? "size-9" : "size-10";
  const titleClass =
    tone === "dark"
      ? "text-white"
      : "text-slate-950";
  const subtextClass =
    tone === "dark"
      ? "text-slate-300"
      : "text-slate-500";

  return (
    <span className="inline-flex min-w-0 items-center gap-2.5">
      {logoUrl && !imageFailed ? (
        <img
          alt={`${companyName} logo`}
          className={`${logoClass} shrink-0 rounded-xl object-contain`}
          height={40}
          loading="lazy"
          onError={() => setImageFailed(true)}
          src={logoUrl}
          width={40}
        />
      ) : (
        <span
          className={`${logoClass} flex shrink-0 items-center justify-center rounded-xl bg-brand shadow-sm`}
        >
          <svg
            aria-hidden="true"
            className={compact ? "size-6" : "size-7"}
            fill="none"
            viewBox="0 0 40 40"
          >
            <circle cx="27" cy="10" fill="var(--brand-ink)" r="4" />
            <path
              d="M27 2v3M27 15v3M19 10h3M32 10h3M21.3 4.3l2.1 2.1M30.6 13.6l2.1 2.1"
              stroke="var(--brand-ink)"
              strokeLinecap="round"
              strokeWidth="1.8"
            />
            <path
              d="M7 17h19l4 15H3l4-15Z"
              fill="var(--brand-ink)"
              stroke="var(--brand-ink)"
              strokeLinejoin="round"
            />
            <path
              d="M11 20 9 29M17 20l-1 9M23 20l1 9M5 25h23"
              stroke="var(--brand)"
              strokeLinecap="round"
              strokeWidth="1.4"
            />
          </svg>
        </span>
      )}
      {!compact ? (
        <span className="min-w-0">
          <span className={`block truncate text-base font-extrabold tracking-tight sm:text-lg ${titleClass}`}>
            {companyName}
          </span>
          {logoSubtext ? (
            <span className={`hidden text-[10px] font-medium uppercase tracking-[0.12em] 2xl:block ${subtextClass}`}>
              {logoSubtext}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
