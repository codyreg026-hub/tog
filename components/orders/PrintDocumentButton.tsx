"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintDocumentButton() {
  return (
    <Button
      className="gap-2 bg-brand text-brand-ink hover:bg-brand-hover"
      onClick={() => window.print()}
      type="button"
    >
      <Printer aria-hidden="true" className="size-4" />
      Print / Save as PDF
    </Button>
  );
}
