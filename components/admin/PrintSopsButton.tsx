"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintSopsButton() {
  return (
    <Button
      className="print:hidden"
      onClick={() => window.print()}
      type="button"
      variant="outline"
    >
      <Printer aria-hidden="true" className="mr-2 size-4" />
      Print SOPs
    </Button>
  );
}
