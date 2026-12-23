"use client";

import { getSafeErrorDigest } from "@/components/errors/error-utils";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  const digest = getSafeErrorDigest(error);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          background: "#f8fafc",
          color: "#0f172a",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "560px",
            boxSizing: "border-box",
            border: "1px solid #dbe3eb",
            borderRadius: "16px",
            padding: "32px",
            background: "#ffffff",
            boxShadow: "0 8px 24px rgba(15, 23, 42, 0.06)",
          }}
        >
          <p
            style={{
              margin: "0 0 10px",
              color: "#155e75",
              fontSize: "12px",
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
            }}
          >
            Page unavailable
          </p>
          <h1 style={{ margin: "0 0 12px", fontSize: "26px" }}>
            We could not load this page
          </h1>
          <p style={{ margin: 0, color: "#475569", lineHeight: 1.6 }}>
            A temporary problem interrupted the page. You can reload it or
            return to the storefront.
          </p>
          {digest ? (
            <p
              style={{
                margin: "18px 0 0",
                color: "#64748b",
                fontFamily: "monospace",
                fontSize: "12px",
              }}
            >
              Reference: {digest}
            </p>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "24px" }}>
            <button
              onClick={() => window.location.reload()}
              style={{
                border: 0,
                borderRadius: "8px",
                padding: "10px 16px",
                background: "#155e75",
                color: "#ffffff",
                cursor: "pointer",
                font: "inherit",
                fontWeight: 600,
              }}
              type="button"
            >
              Reload Page
            </button>
            <a
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                padding: "10px 16px",
                color: "#0f172a",
                textDecoration: "none",
                fontSize: "14px",
                fontWeight: 600,
              }}
            >
              Return to Storefront
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
