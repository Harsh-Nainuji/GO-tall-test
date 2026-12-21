import crypto from 'crypto'

export const ADMIN_SESSION_COOKIE_NAME = 'gotall_admin_session'
const SESSION_TTL_MS = 12 * 60 * 60 * 1000 // 12 hours

// Allow passwordless admin UI unlock when explicitly enabled via env var (e.g. private testing).
// IMPORTANT: Set NEXT_PUBLIC_DISABLE_ADMIN_LOCK=false before opening the app to real public traffic.
export const ADMIN_PASSWORD_DISABLED_FOR_TESTING =
  process.env.NEXT_PUBLIC_DISABLE_ADMIN_LOCK === 'true'

function getServerAdminSecrets(): string[] {
  return [process.env.ADMIN_API_TOKEN, process.env.ADMIN_ACCESS_SECRET]
    .map((s) => (s || '').trim())
    .filter(Boolean)
}

function getSigningSecret(): string {
  const secrets = getServerAdminSecrets()
  if (secrets.length > 0) return secrets[0]
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function verifyServerAdminPasscode(passcode: string): boolean {
  const trimmed = (passcode || '').trim()
  if (!trimmed) return false
  const secrets = getServerAdminSecrets()
  if (secrets.length === 0) return false
  return secrets.some((secret) => safeEqual(trimmed, secret))
}

export function createAdminSessionCookieValue(): string {
  const signingSecret = getSigningSecret()
  if (!signingSecret) {
    throw new Error('Server admin signing secret is not configured')
  }
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + SESSION_TTL_MS,
    }),
    'utf8'
  ).toString('base64url')

  const sig = crypto
    .createHmac('sha256', signingSecret)
    .update(payload)
    .digest('hex')

  return `${payload}.${sig}`
}

export function verifyAdminSessionCookieValue(rawCookie: string | undefined): boolean {
  if (!rawCookie) return false
  const signingSecret = getSigningSecret()
  if (!signingSecret) return false

  const dotIdx = rawCookie.indexOf('.')
  if (dotIdx <= 0) return false
  const payload = rawCookie.slice(0, dotIdx)
  const sig = rawCookie.slice(dotIdx + 1)
  if (!payload || !sig) return false

  const expectedSig = crypto
    .createHmac('sha256', signingSecret)
    .update(payload)
    .digest('hex')

  if (!safeEqual(sig, expectedSig)) return false

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (parsed?.role !== 'admin') return false
    if (typeof parsed?.exp !== 'number' || parsed.exp <= Date.now()) return false
    return true
  } catch {
    return false
  }
}

function parseCookieHeader(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined
  const parts = cookieHeader.split(';')
  for (const part of parts) {
    const eqIdx = part.indexOf('=')
    if (eqIdx === -1) continue
    const k = part.slice(0, eqIdx).trim()
    if (k === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim())
    }
  }
  return undefined
}

/**
 * Client-side helper: Admin API calls rely on the HttpOnly session cookie
 * (`credentials: 'include'`), never on client-exposed secrets.
 */
export function getAdminHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
  return { ...extraHeaders }
}

export const getClientAdminHeaders = getAdminHeaders

/**
 * Server-side verifier for /api/admin/* endpoints.
 * Accepts either a valid HMAC-signed HttpOnly session cookie OR a server-only
 * `x-admin-token` header matching ADMIN_API_TOKEN / ADMIN_ACCESS_SECRET.
 */
export function verifyAdminApiToken(request: Request): boolean {
  const cookieVal = parseCookieHeader(
    request.headers.get('cookie'),
    ADMIN_SESSION_COOKIE_NAME
  )
  if (verifyAdminSessionCookieValue(cookieVal)) {
    return true
  }

  const incomingToken = request.headers.get('x-admin-token')?.trim() || ''
  if (incomingToken && verifyServerAdminPasscode(incomingToken)) {
    return true
  }

  return false
}
