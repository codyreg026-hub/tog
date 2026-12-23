type SocialPlatform =
  | "facebook"
  | "instagram"
  | "x"
  | "linkedin"
  | "youtube"
  | "tiktok"
  | "whatsapp"
  | "email"
  | "link";

function getSocialPlatform(href: string, label: string): SocialPlatform {
  const value = `${href} ${label}`.toLowerCase();

  if (value.includes("facebook.com") || value.includes("fb.com") || value.includes("facebook")) {
    return "facebook";
  }
  if (value.includes("instagram.com") || value.includes("instagram")) {
    return "instagram";
  }
  if (value.includes("x.com") || value.includes("twitter.com") || value.includes("twitter")) {
    return "x";
  }
  if (value.includes("linkedin.com") || value.includes("linkedin")) {
    return "linkedin";
  }
  if (value.includes("youtube.com") || value.includes("youtu.be") || value.includes("youtube")) {
    return "youtube";
  }
  if (value.includes("tiktok.com") || value.includes("tiktok")) {
    return "tiktok";
  }
  if (value.includes("wa.me") || value.includes("whatsapp.com") || value.includes("whatsapp")) {
    return "whatsapp";
  }
  if (href.toLowerCase().startsWith("mailto:")) {
    return "email";
  }
  return "link";
}

export function SocialIcon({ href, label }: { href: string; label: string }) {
  const platform = getSocialPlatform(href, label);

  return (
    <svg
      aria-hidden="true"
      className="size-[18px]"
      fill="none"
      viewBox="0 0 24 24"
    >
      {platform === "facebook" ? (
        <path
          d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.3v3h2.8v8h3.4Z"
          fill="currentColor"
        />
      ) : null}
      {platform === "instagram" ? (
        <>
          <rect
            height="17"
            rx="5"
            stroke="currentColor"
            strokeWidth="2"
            width="17"
            x="3.5"
            y="3.5"
          />
          <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
          <circle cx="17.7" cy="6.5" r="1.2" fill="currentColor" />
        </>
      ) : null}
      {platform === "x" ? (
        <path
          d="M18.9 3H22l-6.8 7.8L23.2 21h-6.3L12 14.7 6.4 21H3.2l7.3-8.4L2.8 3h6.5l4.4 5.8L18.9 3Zm-1.1 16h1.7L8.3 4.9H6.5L17.8 19Z"
          fill="currentColor"
        />
      ) : null}
      {platform === "linkedin" ? (
        <path
          d="M6.5 8.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6ZM5 10h3v9H5v-9Zm5 0h2.9v1.2h.1c.4-.7 1.3-1.5 2.8-1.5 3 0 3.6 2 3.6 4.5V19h-3v-4.3c0-1 0-2.4-1.5-2.4s-1.8 1.1-1.8 2.3V19h-3v-9Z"
          fill="currentColor"
        />
      ) : null}
      {platform === "youtube" ? (
        <>
          <path
            d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.7 12 4.7 12 4.7s-5.9 0-7.6.5a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.5 7.6.5 7.6.5s5.9 0 7.6-.5a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8Z"
            fill="currentColor"
          />
          <path d="m10 15.5 5.2-3.5L10 8.5v7Z" fill="var(--brand-ink, #07263b)" />
        </>
      ) : null}
      {platform === "tiktok" ? (
        <path
          d="M16.5 3c.3 2 1.4 3.4 3.5 3.8v3.1a8.4 8.4 0 0 1-3.5-1.2v6.2a6.1 6.1 0 1 1-6.1-6.1c.4 0 .8 0 1.2.1v3.3a3 3 0 1 0 1.8 2.7V3h3.1Z"
          fill="currentColor"
        />
      ) : null}
      {platform === "whatsapp" ? (
        <>
          <path
            d="M20.2 11.9a8.2 8.2 0 0 1-12.1 7.2L3 20.5l1.5-4.9a8.2 8.2 0 1 1 15.7-3.7Z"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="1.8"
          />
          <path
            d="M8.2 7.8c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.8 1.8c.1.2.1.4 0 .6l-.6.7c-.2.2-.2.4 0 .6.5.9 1.2 1.6 2.1 2.1.2.1.4.1.6-.1l.8-.9c.2-.2.4-.2.7-.1l1.7.8c.3.1.4.3.4.5 0 .3-.2 1-.7 1.4-.5.4-1.1.6-1.8.5-1-.1-2.3-.6-3.8-1.9-1.2-1.1-2-2.4-2.2-3.4-.2-.9.1-1.8.5-2.6Z"
            fill="currentColor"
          />
        </>
      ) : null}
      {platform === "email" ? (
        <>
          <rect
            height="14"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.8"
            width="18"
            x="3"
            y="5"
          />
          <path
            d="m4 7 8 6 8-6"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
          />
        </>
      ) : null}
      {platform === "link" ? (
        <>
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M3.5 12h17M12 3c2.2 2.4 3.3 5.4 3.3 9s-1.1 6.6-3.3 9c-2.2-2.4-3.3-5.4-3.3-9S9.8 5.4 12 3Z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </>
      ) : null}
    </svg>
  );
}
