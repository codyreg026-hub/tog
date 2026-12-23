import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { rateLimitResponse } from "@/lib/rate-limit";
import { requireAdminCapability, RoleAuthorizationError } from "@/lib/rbac";

export const runtime = "nodejs";

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

function isValidImageContent(mimeType: string, bytes: Buffer): boolean {
  if (mimeType === "image/png") {
    return bytes.length >= 8 && bytes.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
  }
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP"
    );
  }
  if (mimeType === "image/svg+xml") {
    const svg = bytes.toString("utf8");
    return (
      /^\uFEFF?\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg\b/i.test(svg) &&
      !/<(?:script|foreignObject|iframe|object|embed)\b|on[a-z]+\s*=|javascript:|<!DOCTYPE|<!ENTITY|@import|url\(\s*["']?(?:https?:|\/\/|data:)|href\s*=\s*["'](?:https?:|\/\/|data:)/i.test(
        svg,
      )
    );
  }
  return false;
}

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const limited = rateLimitResponse(request, "admin-logo-upload", {
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (limited) {
    return limited;
  }

  let actor;
  try {
    actor = await requireAdminCapability("settings");
  } catch (error: unknown) {
    if (error instanceof RoleAuthorizationError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Request must use multipart/form-data.", 400);
  }

  const uploadedFiles = formData.getAll("file");
  const file = uploadedFiles[0];
  if (uploadedFiles.length !== 1 || !(file instanceof File)) {
    return jsonError("Choose exactly one logo file to upload.", 400);
  }
  if (!Object.hasOwn(MIME_EXTENSIONS, file.type)) {
    return jsonError("Logo must be a PNG, JPEG, WebP, or SVG image.", 415);
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
    return jsonError("Logo file must be greater than 0 bytes and no larger than 2 MB.", 413);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isValidImageContent(file.type, bytes)) {
    return jsonError("The uploaded file content does not match its image type.", 415);
  }

  const filename = `${randomUUID().replaceAll("-", "")}.${MIME_EXTENSIONS[file.type]}`;
  const uploadDirectory = path.join(process.cwd(), "public", "uploads", "brand");
  const filePath = path.join(uploadDirectory, filename);
  const url = `/uploads/brand/${filename}`;

  try {
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(filePath, bytes, { flag: "wx" });
    try {
      await prisma.$transaction((tx) =>
        writeAuditLog(tx, {
          actorId: actor.id,
          actorRole: actor.role,
          action: "brand.logo_uploaded",
          targetEntity: "SiteSettings",
          targetId: "default",
          metadata: {
            url,
            mimeType: file.type,
            sizeBytes: file.size,
          },
        }),
      );
    } catch (error: unknown) {
      try {
        await unlink(filePath);
      } catch (cleanupError: unknown) {
        console.error("Could not remove a logo file after its audit failed.", cleanupError);
      }
      throw error;
    }

    return NextResponse.json(
      { url },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    console.error("Brand logo upload failed.", error);
    return jsonError("The logo could not be uploaded. Please try again.", 500);
  }
}
