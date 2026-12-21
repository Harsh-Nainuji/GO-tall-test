import { NextResponse } from 'next/server'
import { checkRateLimit } from '@/lib/rate-limit'
import {
  ADMIN_PASSWORD_DISABLED_FOR_TESTING,
  ADMIN_SESSION_COOKIE_NAME,
  createAdminSessionCookieValue,
  verifyAdminApiToken,
  verifyServerAdminPasscode,
} from '@/lib/admin-auth'

function attachSessionCookie(response: NextResponse, value: string) {
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE_NAME,
    value,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 12 * 60 * 60,
  })
}

export async function GET(request: Request) {
  if (!verifyAdminApiToken(request)) {
    return NextResponse.json({ authenticated: false }, { status: 401 })
  }
  return NextResponse.json({ authenticated: true })
}

export async function POST(request: Request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    'admin-login'

  const rl = checkRateLimit(`admin-auth:${ip}`, { limit: 10, windowMs: 10 * 60 * 1000 })
  if (!rl.allowed) {
    return NextResponse.json(
      { authenticated: false, error: 'Too many login attempts. Please wait 10 minutes.' },
      { status: 429 }
    )
  }

  const body = await request.json().catch(() => ({}))
  const passcode = typeof body.passcode === 'string' ? body.passcode : ''
  const autoUnlock = body.autoUnlock === true && ADMIN_PASSWORD_DISABLED_FOR_TESTING

  if (!autoUnlock && !verifyServerAdminPasscode(passcode)) {
    return NextResponse.json(
      { authenticated: false, error: 'Invalid administrator passcode' },
      { status: 401 }
    )
  }

  try {
    const cookieVal = createAdminSessionCookieValue()
    const res = NextResponse.json({ authenticated: true })
    attachSessionCookie(res, cookieVal)
    return res
  } catch (err: any) {
    return NextResponse.json(
      { authenticated: false, error: err?.message || 'Admin auth is not configured on server' },
      { status: 503 }
    )
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false })
  res.cookies.set({
    name: ADMIN_SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
  return res
}
