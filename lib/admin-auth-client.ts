// Client-safe admin auth helpers (zero Node.js crypto / Buffer imports).
// Server-only session verification lives in lib/admin-auth.ts.

// Passwordless admin access is enabled by default while testing so you don't need
// to enter a passcode on every visit.
// IMPORTANT: Before launching to real public users, set NEXT_PUBLIC_DISABLE_ADMIN_LOCK=false
// in Vercel Environment Variables and redeploy to re-enable the passcode screen.
export const ADMIN_PASSWORD_DISABLED_FOR_TESTING =
  process.env.NEXT_PUBLIC_DISABLE_ADMIN_LOCK !== 'false'

/**
 * Client-side helper: Admin API calls rely on the HttpOnly session cookie
 * (`credentials: 'include'`), never on client-exposed secrets.
 */
export function getAdminHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
  return { ...extraHeaders }
}

export const getClientAdminHeaders = getAdminHeaders
