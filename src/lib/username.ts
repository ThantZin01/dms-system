export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function usernameToInternalEmail(username: string): string {
  const normalized = normalizeUsername(username);
  // Keep clean ASCII local-parts readable; hex-encode anything with spaces or non-ASCII characters
  // so Better Auth's internal email format check always passes.
  const isSafeAscii =
    /^[a-z0-9._-]+$/.test(normalized) &&
    !normalized.startsWith(".") &&
    !normalized.endsWith(".") &&
    !normalized.includes("..");

  if (isSafeAscii && normalized.length > 0 && normalized.length <= 64) {
    return `${normalized}@dms.local`;
  }

  let hex = "";
  const bytes = new TextEncoder().encode(normalized);
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return `u_${hex || "user"}@dms.local`;
}

export function getDisplayUsername(
  user?: { username?: string | null; email?: string | null } | null
): string {
  if (!user) return "";
  if (user.username) return user.username;
  if (user.email) return user.email.split("@")[0];
  return "";
}
