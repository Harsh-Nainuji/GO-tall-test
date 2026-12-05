/**
 * Centralized Admin authentication helper.
 * Set ADMIN_PASSWORD_DISABLED_FOR_TESTING = false before final production deployment
 * to re-enable the Admin PIN lockscreen & API token enforcement.
 */
export const ADMIN_PASSWORD_DISABLED_FOR_TESTING = true

export function getClientAdminToken(): string {
  if (typeof window !== 'undefined') {
    return (
      sessionStorage.getItem('gotall_admin_token') ||
      process.env.NEXT_PUBLIC_ADMIN_PIN ||
      'GoTall@Admin2026'
    )
  }
  return process.env.NEXT_PUBLIC_ADMIN_PIN || 'GoTall@Admin2026'
}

export function getClientAdminHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'x-admin-token': getClientAdminToken(),
    ...(extra || {}),
  }
}

export function verifyAdminApiToken(request: Request): boolean {
  if (ADMIN_PASSWORD_DISABLED_FOR_TESTING) {
    return true
  }

  const incomingToken = request.headers.get('x-admin-token')?.trim() || ''
  const validToken = (
    process.env.ADMIN_API_TOKEN ||
    process.env.NEXT_PUBLIC_ADMIN_PIN ||
    'GoTall@Admin2026'
  ).trim()

  return Boolean(incomingToken) && incomingToken === validToken
}
