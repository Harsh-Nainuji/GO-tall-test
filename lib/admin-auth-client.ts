// Client-safe admin auth helpers (zero Node.js crypto / Buffer imports).
// Server-only session verification lives in lib/admin-auth.ts.

export const ADMIN_PASSWORD_DISABLED_FOR_TESTING =
  process.env.NEXT_PUBLIC_DISABLE_ADMIN_LOCK === 'true'

/**
 * Client-side helper: Admin API calls rely on the HttpOnly session cookie
 * (`credentials: 'include'`), never on client-exposed secrets.
 */
export function getAdminHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
  return { ...extraHeaders }
}

export const getClientAdminHeaders = getAdminHeaders
