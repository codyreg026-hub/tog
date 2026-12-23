"use client";

import { useRef, useState, type CSSProperties } from "react";
import { z } from "zod";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const BRAND_COLOR_DEFAULT = "#38b6ff";
const uploadResponseSchema = z.object({ url: z.string().startsWith("/") });

export function BrandSettingsFields({
  companyName,
  logoSubtext,
  logoUrl: initialLogoUrl,
  brandColorHex: initialBrandColorHex,
}: {
  companyName: string;
  logoSubtext: string;
  logoUrl: string | null;
  brandColorHex: string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewName, setPreviewName] = useState(companyName);
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl ?? "");
  const [brandColorHex, setBrandColorHex] = useState(initialBrandColorHex);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const validColor = /^#[0-9A-Fa-f]{6}$/.test(brandColorHex);
  const previewStyle = {
    "--brand": validColor ? brandColorHex : BRAND_COLOR_DEFAULT,
  } as CSSProperties;

  async function uploadLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const fileInput = event.currentTarget;
    const file = fileInput.files?.[0];
    if (!file) {
      return;
    }

    setUploading(true);
    setUploadError(null);
    setUploadMessage(null);
    const formData = new FormData();
    formData.set("file", file);

    try {
      const response = await fetch("/api/admin/upload/logo", {
        method: "POST",
        body: formData,
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const errorResult = z.object({ error: z.string() }).safeParse(payload);
        setUploadError(
          errorResult.success
            ? errorResult.data.error
            : "Logo upload failed. Please try again.",
        );
        return;
      }

      const parsed = uploadResponseSchema.safeParse(payload);
      if (!parsed.success) {
        setUploadError("The upload service returned an invalid logo URL.");
        return;
      }
      setLogoUrl(parsed.data.url);
      setUploadMessage("Logo uploaded. Save settings to publish it.");
    } catch {
      setUploadError("Logo upload failed. Please check your connection and retry.");
    } finally {
      setUploading(false);
      fileInput.value = "";
    }
  }

  return (
    <Card className="border-brand-border bg-white">
      <CardHeader>
        <CardTitle className="text-lg">Brand Logo &amp; Theme Color</CardTitle>
        <p className="text-sm leading-6 text-slate-600">
          Preview your storefront identity and primary brand treatment before publishing.
        </p>
      </CardHeader>
      <CardContent className="grid gap-6">
        <div className="grid gap-3 sm:grid-cols-2" style={previewStyle}>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Light background
            </p>
            <BrandLogo
              companyName={previewName || "Company name"}
              logoSubtext={logoSubtext}
              logoUrl={logoUrl || null}
            />
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-300">
              Dark background
            </p>
            <BrandLogo
              companyName={previewName || "Company name"}
              logoSubtext={logoSubtext}
              logoUrl={logoUrl || null}
              tone="dark"
            />
          </div>
        </div>

        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          Company name
          <Input
            autoComplete="organization"
            maxLength={191}
            name="companyName"
            onChange={(event) => setPreviewName(event.currentTarget.value)}
            required
            value={previewName}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Logo URL
            <Input
              autoComplete="url"
              maxLength={2048}
              name="logoUrl"
              onChange={(event) => setLogoUrl(event.currentTarget.value)}
              placeholder="/uploads/brand/logo.webp or https://example.com/logo.png"
              value={logoUrl}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              aria-label="Upload company logo"
              className="sr-only"
              onChange={uploadLogo}
              ref={fileInputRef}
              type="file"
            />
            <Button
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              type="button"
              variant="outline"
            >
              {uploading ? "Uploading..." : "Upload logo"}
            </Button>
            <Button
              disabled={!logoUrl}
              onClick={() => {
                setLogoUrl("");
                setUploadMessage(null);
              }}
              type="button"
              variant="outline"
            >
              Remove Logo
            </Button>
          </div>
        </div>
        {uploadError ? (
          <p className="text-sm text-red-700" role="alert">{uploadError}</p>
        ) : uploadMessage ? (
          <p className="text-sm text-brand-ink" role="status">{uploadMessage}</p>
        ) : null}

        <div
          className="grid gap-4 rounded-xl border border-brand-border bg-brand-soft p-4 sm:grid-cols-[auto_1fr] sm:items-end"
          style={previewStyle}
        >
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Brand color
            <input
              aria-label="Choose brand color"
              className="h-10 w-20 cursor-pointer rounded-md border border-slate-300 bg-white p-1"
              onChange={(event) => setBrandColorHex(event.currentTarget.value)}
              type="color"
              value={validColor ? brandColorHex : BRAND_COLOR_DEFAULT}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Hex value
            <Input
              maxLength={7}
              name="brandColorHex"
              onChange={(event) => setBrandColorHex(event.currentTarget.value)}
              pattern="^#[0-9A-Fa-f]{6}$"
              required
              value={brandColorHex}
            />
          </label>
          <div
            className="flex items-center justify-between gap-3 rounded-lg border border-brand-border bg-white p-3 sm:col-span-2"
          >
            <span className="text-sm text-slate-700">Primary action preview</span>
            <span className="rounded-md bg-brand px-4 py-2 text-sm font-bold text-brand-ink">
              Brand button
            </span>
          </div>
          <Button
            className="sm:col-span-2 sm:justify-self-start"
            onClick={() => setBrandColorHex(BRAND_COLOR_DEFAULT)}
            type="button"
            variant="outline"
          >
            Reset to #38b6ff
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
