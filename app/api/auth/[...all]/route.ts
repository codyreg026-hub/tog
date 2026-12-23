import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { handleBetterAuthPost } from "@/lib/auth-route";

const handlers = toNextJsHandler(auth);

export const GET = handlers.GET;
export const POST = handleBetterAuthPost;
