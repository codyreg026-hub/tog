import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  cloudinarySignature,
  deleteCloudinaryImage,
  getCloudinaryConfig,
  isCloudinaryUrl,
  parseStoredCloudinaryPhotoUrls,
} from "@/lib/cloudinary-images";
import { prisma } from "@/lib/prisma";
import { rateLimitResponse } from "@/lib/rate-limit";
import { requireAdminCapability, RoleAuthorizationError } from "@/lib/rbac";

export const runtime = "nodejs";

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024;
const MAX_REQUEST_SIZE_BYTES = MAX_FILE_SIZE_BYTES + 64 * 1024;
const MAX_INSPECTION_PHOTOS = 10;

const cloudinaryUploadResponseSchema = z
  .object({
    secure_url: z
      .string()
      .url()
      .refine(isCloudinaryUrl),
    public_id: z.string().min(1).max(512),
    resource_type: z.literal("image"),
  })
  .passthrough();

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isValidImageContent(mimeType: string, bytes: Buffer): boolean {
  if (mimeType === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )
    );
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP"
    );
  }
  return false;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const limited = rateLimitResponse(request, "technician-photo-upload", {
    limit: 20,
    windowMs: 60 * 60 * 1000,
  });
  if (limited) {
    return limited;
  }

  let actor;
  try {
    actor = await requireAdminCapability("dispatch");
  } catch (error: unknown) {
    if (error instanceof RoleAuthorizationError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }
  if (actor.role !== "TECHNICIAN") {
    return jsonError("Only assigned technicians can upload inspection photos.", 403);
  }

  const { id } = await params;
  const parsedId = z.string().trim().min(1).max(191).safeParse(id);
  if (!parsedId.success) {
    return jsonError("Invalid site survey reference.", 400);
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_SIZE_BYTES) {
    return jsonError("Photo upload must be no larger than 8 MB.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (error: unknown) {
    console.error("Could not parse field photo upload form data.", error);
    return jsonError("Request must use multipart form data.", 400);
  }

  const files = formData.getAll("file");
  const file = files[0];
  if (files.length !== 1 || !(file instanceof File)) {
    return jsonError("Choose exactly one inspection photo.", 400);
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return jsonError("Photos must be JPEG, PNG, or WebP images.", 415);
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
    return jsonError("Photo must be greater than 0 bytes and no larger than 8 MB.", 413);
  }

  let survey;
  try {
    survey = await prisma.siteSurveyBooking.findFirst({
      where: {
        id: parsedId.data,
        assignedTechnicianId: actor.id,
        status: { in: ["SCHEDULED", "ASSIGNED", "IN_PROGRESS"] },
      },
      select: { id: true, inspectionPhotoUrls: true },
    });
  } catch (error: unknown) {
    console.error("Could not verify the assigned survey for photo upload.", error);
    return jsonError("Photo upload is temporarily unavailable.", 500);
  }
  if (!survey) {
    return jsonError("No active survey assigned to your account was found.", 404);
  }

  let photoUrls: string[];
  try {
    photoUrls = parseStoredCloudinaryPhotoUrls(survey.inspectionPhotoUrls);
  } catch (error: unknown) {
    console.error("Stored inspection photo list could not be read.", error);
    return jsonError("The saved inspection photo list needs staff attention.", 500);
  }
  if (photoUrls.length >= MAX_INSPECTION_PHOTOS) {
    return jsonError("This survey already has the maximum of 10 inspection photos.", 409);
  }

  let config: ReturnType<typeof getCloudinaryConfig>;
  try {
    config = getCloudinaryConfig();
  } catch (error: unknown) {
    console.error("Cloudinary field photo configuration is invalid.", error);
    return jsonError("Photo storage is not configured. Contact an administrator.", 503);
  }

  let fileBytes: ArrayBuffer;
  try {
    fileBytes = await file.arrayBuffer();
  } catch (error: unknown) {
    console.error("Could not read the field inspection photo.", error);
    return jsonError("The uploaded photo could not be read.", 400);
  }
  const bytes = Buffer.from(fileBytes);
  if (!isValidImageContent(file.type, bytes)) {
    return jsonError("The photo contents do not match the selected image type.", 415);
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const publicId = randomUUID();
  const folder = `site-inspections/${survey.id}`;
  const signatureParameters = { folder, public_id: publicId, timestamp };
  const cloudForm = new FormData();
  cloudForm.set("file", new Blob([fileBytes], { type: file.type }), file.name);
  cloudForm.set("api_key", config.apiKey);
  cloudForm.set("timestamp", timestamp);
  cloudForm.set("folder", folder);
  cloudForm.set("public_id", publicId);
  cloudForm.set(
    "signature",
    cloudinarySignature(signatureParameters, config.apiSecret),
  );

  let uploadedPublicId: string | null = null;
  try {
    const uploadResponse = await fetch(
      `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
      {
        method: "POST",
        body: cloudForm,
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      },
    );
    const uploadPayload: unknown = await uploadResponse.json();
    const upload = cloudinaryUploadResponseSchema.safeParse(uploadPayload);
    if (!uploadResponse.ok || !upload.success) {
      console.error("Cloudinary rejected a field photo upload.", {
        status: uploadResponse.status,
      });
      return jsonError("The inspection photo could not be stored.", 502);
    }
    uploadedPublicId = upload.data.public_id;

    const nextPhotoUrls = [...photoUrls, upload.data.secure_url];
    const updated = await prisma.siteSurveyBooking.updateMany({
      where: {
        id: survey.id,
        assignedTechnicianId: actor.id,
        status: { in: ["SCHEDULED", "ASSIGNED", "IN_PROGRESS"] },
        inspectionPhotoUrls: survey.inspectionPhotoUrls,
      },
      data: { inspectionPhotoUrls: JSON.stringify(nextPhotoUrls) },
    });
    if (updated.count !== 1) {
      await deleteCloudinaryImage(uploadedPublicId, config);
      return jsonError("The survey changed during upload. Refresh and try again.", 409);
    }

    return NextResponse.json(
      { url: upload.data.secure_url, photoUrls: nextPhotoUrls },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: unknown) {
    if (uploadedPublicId) {
      try {
        await deleteCloudinaryImage(uploadedPublicId, config);
      } catch (cleanupError: unknown) {
        console.error("Could not remove an unattached inspection photo.", cleanupError);
      }
    }
    console.error("Field inspection photo upload failed.", error);
    return jsonError("The inspection photo could not be uploaded. Try again.", 500);
  }
}
