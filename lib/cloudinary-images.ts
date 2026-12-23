import { createHash } from "node:crypto";
import { z } from "zod";

const cloudinaryConfigSchema = z
  .object({
    cloudName: z.string().regex(/^[A-Za-z0-9-]{1,128}$/),
    apiKey: z.string().trim().min(1).max(512),
    apiSecret: z.string().trim().min(1).max(512),
  })
  .strict();

const cloudinaryDestroyResponseSchema = z
  .object({ result: z.enum(["ok", "not found"]) })
  .passthrough();

const photoUrlsSchema = z
  .array(
    z
      .string()
      .url()
      .refine(isCloudinaryUrl),
  )
  .max(10);

export function isCloudinaryUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com";
  } catch {
    return false;
  }
}

export function getCloudinaryConfig() {
  const parsed = cloudinaryConfigSchema.safeParse({
    cloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "",
    apiKey: process.env.CLOUDINARY_API_KEY?.trim() ?? "",
    apiSecret: process.env.CLOUDINARY_API_SECRET?.trim() ?? "",
  });
  if (!parsed.success) {
    throw new Error("Cloudinary is not configured for inspection photo management.");
  }
  return parsed.data;
}

export function cloudinarySignature(
  parameters: Record<string, string>,
  apiSecret: string,
): string {
  const parameterString = Object.keys(parameters)
    .sort()
    .map((key) => `${key}=${parameters[key]}`)
    .join("&");
  return createHash("sha1")
    .update(`${parameterString}${apiSecret}`)
    .digest("hex");
}

export function parseStoredCloudinaryPhotoUrls(value: string | null): string[] {
  if (!value) {
    return [];
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(value);
  } catch (error: unknown) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    throw new Error("Stored inspection photo list is invalid JSON.");
  }
  const parsed = photoUrlsSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error("Stored inspection photo list is invalid.");
  }
  return parsed.data;
}

export function getCloudinaryImagePublicId(
  imageUrl: string,
  cloudName: string,
): string {
  if (!isCloudinaryUrl(imageUrl)) {
    throw new Error("Inspection photo URL is not a Cloudinary image URL.");
  }
  const pathParts = new URL(imageUrl).pathname.split("/").filter(Boolean);
  if (
    pathParts[0] !== cloudName ||
    pathParts[1] !== "image" ||
    pathParts[2] !== "upload"
  ) {
    throw new Error("Inspection photo URL does not match the configured Cloudinary account.");
  }
  const publicIdParts = pathParts.slice(3);
  if (publicIdParts[0] && /^v\d+$/.test(publicIdParts[0])) {
    publicIdParts.shift();
  }
  const lastPart = publicIdParts.at(-1);
  if (!lastPart || !/\.(?:jpe?g|png|webp)$/i.test(lastPart)) {
    throw new Error("Inspection photo URL does not contain a supported image identifier.");
  }
  publicIdParts[publicIdParts.length - 1] = lastPart.replace(
    /\.(?:jpe?g|png|webp)$/i,
    "",
  );
  if (
    publicIdParts.length < 2 ||
    publicIdParts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))
  ) {
    throw new Error("Inspection photo URL contains an invalid image identifier.");
  }
  return publicIdParts.join("/");
}

export async function deleteCloudinaryImage(
  publicId: string,
  config: ReturnType<typeof getCloudinaryConfig>,
): Promise<void> {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const parameters = { public_id: publicId, timestamp };
  const body = new FormData();
  body.set("public_id", publicId);
  body.set("timestamp", timestamp);
  body.set("api_key", config.apiKey);
  body.set("signature", cloudinarySignature(parameters, config.apiSecret));

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/image/destroy`,
    {
      method: "POST",
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    },
  );
  const payload: unknown = await response.json();
  const parsed = cloudinaryDestroyResponseSchema.safeParse(payload);
  if (
    !response.ok ||
    !parsed.success ||
    !["ok", "not found"].includes(parsed.data.result)
  ) {
    throw new Error("Cloudinary rejected deletion of a customer inspection photo.");
  }
}

export async function deleteCloudinaryInspectionPhotos(
  imageUrls: readonly string[],
): Promise<void> {
  if (imageUrls.length === 0) {
    return;
  }
  const config = getCloudinaryConfig();
  for (const imageUrl of imageUrls) {
    await deleteCloudinaryImage(
      getCloudinaryImagePublicId(imageUrl, config.cloudName),
      config,
    );
  }
}
