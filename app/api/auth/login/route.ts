import { handleAuthOperation } from "@/lib/auth-route";

export const runtime = "nodejs";

export function POST(request: Request) {
  return handleAuthOperation(request, "login", "/api/auth/sign-in/email");
}
