import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const FILE_MIME_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  webp: "image/webp",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ filename: string }> },
) {
  const { filename } = await params;
  const match = /^([a-f0-9]{32})\.(jpg|png|svg|webp)$/.exec(filename);
  if (!match) {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const file = await readFile(
      path.join(process.cwd(), "public", "uploads", "brand", filename),
    );
    return new Response(new Uint8Array(file), {
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "Content-Type": FILE_MIME_TYPES[match[2]],
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return new NextResponse(null, { status: 404 });
    }
    console.error("Could not read uploaded brand logo.", error);
    return NextResponse.json(
      { error: "The uploaded logo could not be served." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
