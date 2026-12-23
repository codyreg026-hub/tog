import { NextResponse } from "next/server";
import { createCustomerDataCsv } from "@/lib/customer-data-export-format";
import { getCustomerDataExport } from "@/lib/customer-data-export";
import { requireRoleLevel, RoleAuthorizationError } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let actor;
  try {
    actor = await requireRoleLevel("CUSTOMER");
  } catch (error: unknown) {
    if (error instanceof RoleAuthorizationError) {
      return new NextResponse(error.message, { status: error.status });
    }
    throw error;
  }
  if (actor.role !== "CUSTOMER") {
    return new NextResponse("Customer access required.", { status: 403 });
  }

  const data = await getCustomerDataExport(actor.id);
  if (!data) {
    return new NextResponse("Active customer account not found.", { status: 404 });
  }

  try {
    return new NextResponse(`\uFEFF${createCustomerDataCsv(data)}`, {
      headers: {
        "Cache-Control": "no-store",
        "Content-Disposition": 'attachment; filename="customer-data-export.csv"',
        "Content-Type": "text/csv; charset=utf-8",
      },
    });
  } catch (error: unknown) {
    console.error("Could not format the signed-in customer's CSV data export.", error);
    return new NextResponse("Customer data export could not be formatted.", {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
