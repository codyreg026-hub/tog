type Environment = Record<string, string | undefined>;

const PLACEHOLDER_PATTERN =
  /^(?:(?:change|replace)(?:[-_ ]?(?:me|this))?(?:[-_ ].*)?|your(?:[-_ ].*)?|placeholder|example|dummy|password|secret|test|(?:db|database)_(?:user|password|name|host|url|secret|key))$/i;

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_PATTERN.test(value.trim());
}

function isStrongSecret(value: string | undefined): boolean {
  if (!value || value.trim() !== value || value.length < 32 || isPlaceholder(value)) {
    return false;
  }
  return new Set(value).size >= 12 && !/^(.{1,4})\1+$/.test(value);
}

function parseHttpsUrl(value: string | undefined): URL | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.hash
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function isPublicHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host.includes(".") &&
    !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) &&
    !host.endsWith(".localhost") &&
    !host.endsWith(".local") &&
    !host.endsWith(".test") &&
    !host.endsWith(".example") &&
    !host.endsWith(".example.org") &&
    !host.endsWith(".example.com") &&
    !host.endsWith(".example.net") &&
    !host.endsWith(".invalid") &&
    host !== "example.org" &&
    host !== "example.com" &&
    host !== "example.net" &&
    !host.startsWith("127.") &&
    !host.startsWith("10.") &&
    !host.startsWith("192.168.") &&
    !/^172\.(?:1[6-9]|2\d|3[01])\./.test(host)
  );
}

function isCanonicalOrigin(value: string | undefined): URL | null {
  const url = parseHttpsUrl(value);
  if (
    !url ||
    (url.pathname !== "/" && url.pathname !== "") ||
    url.search ||
    !isPublicHostname(url.hostname)
  ) {
    return null;
  }
  return url;
}

export function productionConfigurationIssues(
  env: Environment = process.env,
): string[] {
  if (env.NODE_ENV !== "production") {
    return [];
  }

  const issues: string[] = [];
  const authUrl = isCanonicalOrigin(env.BETTER_AUTH_URL);
  const appUrl = isCanonicalOrigin(env.NEXT_PUBLIC_APP_URL);
  if (!authUrl) {
    issues.push("BETTER_AUTH_URL must be a public HTTPS origin.");
  }
  if (!appUrl) {
    issues.push("NEXT_PUBLIC_APP_URL must be a public HTTPS origin.");
  }
  if (authUrl && appUrl && authUrl.origin !== appUrl.origin) {
    issues.push("BETTER_AUTH_URL and NEXT_PUBLIC_APP_URL must match.");
  }

  if (!isStrongSecret(env.BETTER_AUTH_SECRET)) {
    issues.push("BETTER_AUTH_SECRET must be a unique, non-placeholder secret of at least 32 characters.");
  }
  if (!isStrongSecret(env.MPESA_CALLBACK_SECRET)) {
    issues.push("MPESA_CALLBACK_SECRET must be a unique, non-placeholder secret of at least 32 characters.");
  }
  if (env.MPESA_ENVIRONMENT?.trim().toLowerCase() !== "production") {
    issues.push("MPESA_ENVIRONMENT must be production in production mode.");
  }

  for (const key of [
    "MPESA_CONSUMER_KEY",
    "MPESA_CONSUMER_SECRET",
    "MPESA_PASSKEY",
  ]) {
    const value = env[key]?.trim();
    if (!value || isPlaceholder(value)) {
      issues.push(`${key} must contain a configured, non-placeholder Daraja credential.`);
    }
  }
  const shortcode = env.MPESA_SHORTCODE?.trim() ?? "";
  if (!/^\d{5,6}$/.test(shortcode) || shortcode === "174379") {
    issues.push("MPESA_SHORTCODE must be a 5- or 6-digit production shortcode.");
  }

  const callbackUrl = parseHttpsUrl(env.MPESA_CALLBACK_URL);
  if (
    !callbackUrl ||
    !isPublicHostname(callbackUrl.hostname) ||
    callbackUrl.pathname !== "/api/payments/mpesa/callback"
  ) {
    issues.push("MPESA_CALLBACK_URL must be a public HTTPS callback endpoint.");
  } else {
    const querySecret = callbackUrl.searchParams.get("callbackSecret");
    if (
      [...callbackUrl.searchParams.keys()].some((key) => key !== "callbackSecret") ||
      (querySecret !== null && querySecret !== env.MPESA_CALLBACK_SECRET)
    ) {
      issues.push("MPESA_CALLBACK_URL may only include the matching callbackSecret query parameter.");
    }
  }

  const databaseUrl = env.DATABASE_URL;
  try {
    const parsedDatabaseUrl = new URL(databaseUrl ?? "");
    if (
      !["mysql:", "mariadb:"].includes(parsedDatabaseUrl.protocol) ||
      !parsedDatabaseUrl.username ||
      parsedDatabaseUrl.username.toLowerCase() === "root" ||
      !parsedDatabaseUrl.password ||
      isPlaceholder(decodeURIComponent(parsedDatabaseUrl.password))
    ) {
      issues.push("DATABASE_URL must use MySQL with a dedicated non-root user and a configured password.");
    }
  } catch {
    issues.push("DATABASE_URL must be a valid MySQL connection URL.");
  }

  return issues;
}

export function assertProductionConfiguration(
  env: Environment = process.env,
): void {
  const issues = productionConfigurationIssues(env);
  if (issues.length > 0) {
    throw new Error(`Invalid production configuration: ${issues.join(" ")}`);
  }
}
