"use client";

import Image from "next/image";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";

const uploadResponseSchema = z.object({
  url: z.string().url(),
  photoUrls: z.array(z.string().url()).max(10),
});

const errorResponseSchema = z.object({ error: z.string() });

export function FieldPhotoUpload({
  surveyId,
  initialPhotoUrls,
}: {
  surveyId: string;
  initialPhotoUrls: string[];
}) {
  const [photoUrls, setPhotoUrls] = useState(initialPhotoUrls);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function uploadPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) {
      return;
    }
    setUploading(true);
    setMessage(null);

    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch(
        `/api/admin/field/${encodeURIComponent(surveyId)}/photos`,
        { method: "POST", body, cache: "no-store" },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        const errorResult = errorResponseSchema.safeParse(payload);
        setMessage(
          errorResult.success
            ? errorResult.data.error
            : "The photo could not be uploaded.",
        );
        return;
      }

      const parsed = uploadResponseSchema.safeParse(payload);
      if (!parsed.success) {
        setMessage("The upload service returned an invalid response.");
        return;
      }
      setPhotoUrls(parsed.data.photoUrls);
      setMessage("Photo added to the site inspection.");
    } catch {
      console.error("Unable to upload a site inspection photo.");
      setMessage("Photo upload is unavailable. Check your connection and retry.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="grid gap-3 rounded-xl border border-slate-200 p-3">
      <label className="grid gap-1 text-xs font-semibold text-slate-600">
        Site inspection photos (JPEG, PNG, or WebP; up to 8 MB each)
        <input
          accept="image/jpeg,image/png,image/webp"
          className="block w-full text-sm font-normal text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-semibold"
          disabled={uploading || photoUrls.length >= 10}
          onChange={uploadPhoto}
          type="file"
        />
      </label>
      {uploading ? (
        <p className="text-sm text-slate-600" role="status">
          Uploading photo…
        </p>
      ) : null}
      {message ? (
        <p className="text-sm text-slate-600" role="status">
          {message}
        </p>
      ) : null}
      {photoUrls.length > 0 ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {photoUrls.map((url) => (
            <a
              className="overflow-hidden rounded-md border border-slate-200"
              href={url}
              key={url}
              rel="noreferrer"
              target="_blank"
            >
              <Image
                alt="Site inspection"
                className="h-28 w-full object-cover"
                height={224}
                src={url}
                unoptimized
                width={336}
              />
            </a>
          ))}
        </div>
      ) : null}
    </section>
  );
}
