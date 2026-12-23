export function getSafeErrorDigest(error: unknown): string | null {
  if (
    typeof error !== "object" ||
    error === null ||
    !("digest" in error) ||
    typeof error.digest !== "string" ||
    !/^[A-Za-z0-9._-]{1,128}$/.test(error.digest)
  ) {
    return null;
  }
  return error.digest;
}
