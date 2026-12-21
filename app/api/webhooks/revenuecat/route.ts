import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

function getServiceSupabase() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    throw new Error('Server Supabase configuration missing')
  }
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function verifyWebhookAuth(request: Request): boolean {
  const configuredSecret = (process.env.REVENUECAT_WEBHOOK_SECRET || '').trim()
  if (!configuredSecret) return false

  const header = (request.headers.get('authorization') || '').trim()
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : header
  if (!bearer) return false
  return safeEqual(bearer, configuredSecret)
}

function mapProductToPlan(productId: string | undefined, entitlementIds: string[] = []): {
  isPremium: boolean
  activePlanId: string
  subscriptionTier: string
} {
  const combined = `${productId || ''} ${entitlementIds.join(' ')}`.toLowerCase()
  if (combined.includes('lifetime')) {
    return { isPremium: true, activePlanId: 'plan_lifetime', subscriptionTier: 'Lifetime VIP' }
  }
  if (combined.includes('annual') || combined.includes('yearly')) {
    return { isPremium: true, activePlanId: 'plan_pro_annual', subscriptionTier: 'Pro Annual' }
  }
  if (combined.includes('monthly') || combined.includes('pro')) {
    return { isPremium: true, activePlanId: 'plan_pro_monthly', subscriptionTier: 'Pro Monthly' }
  }
  return { isPremium: false, activePlanId: 'plan_free', subscriptionTier: 'Free' }
}

const GRANT_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'PRODUCT_CHANGE',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'TRANSFER',
])

const REVOKE_EVENTS = new Set(['EXPIRATION'])

const SOFT_NOTICE_EVENTS = new Set(['CANCELLATION', 'BILLING_ISSUE'])

export async function POST(request: Request) {
  if (!verifyWebhookAuth(request)) {
    return NextResponse.json(
      { error: 'Unauthorized webhook request' },
      { status: 401 }
    )
  }

  let body: any = null
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  const event = body?.event
  const eventType = String(event?.type || '').toUpperCase()
  const appUserId = typeof event?.app_user_id === 'string' ? event.app_user_id.trim() : ''
  const productId = typeof event?.product_id === 'string' ? event.product_id : undefined
  const entitlementIds = Array.isArray(event?.entitlement_ids)
    ? event.entitlement_ids.map((e: unknown) => String(e))
    : []

  if (!eventType || !appUserId) {
    return NextResponse.json({ received: true, skipped: 'missing_type_or_user' })
  }

  try {
    const supabase = getServiceSupabase()

    if (GRANT_EVENTS.has(eventType)) {
      const mapped = mapProductToPlan(productId, entitlementIds)
      const expiresMs = typeof event?.expiration_at_ms === 'number' ? event.expiration_at_ms : null
      const isExpired = expiresMs !== null && expiresMs <= Date.now()
      const finalPlan = isExpired
        ? { isPremium: false, activePlanId: 'plan_free', subscriptionTier: 'Free' }
        : mapped

      const { error } = await supabase
        .from('profiles')
        .update({
          is_premium: finalPlan.isPremium,
          active_plan_id: finalPlan.activePlanId,
          subscription_tier: finalPlan.subscriptionTier,
          updated_at: new Date().toISOString(),
        })
        .or(`id.eq.${appUserId},user_id.eq.${appUserId}`)

      if (error) {
        return NextResponse.json({ error: 'Failed to update profile subscription' }, { status: 500 })
      }

      // Record payment idempotently when transaction id & positive price exist
      const txId =
        typeof event?.transaction_id === 'string' && event.transaction_id.trim()
          ? event.transaction_id.trim()
          : typeof event?.id === 'string'
            ? event.id.trim()
            : null
      const priceUsd = Number(event?.price_in_purchased_currency ?? event?.price ?? 0)
      if (txId && priceUsd > 0 && !isExpired) {
        await supabase.from('payments').upsert(
          {
            id: `rc_${txId}`,
            user_id: appUserId,
            revenuecat_original_transaction_id: event?.original_transaction_id || txId,
            product_id: productId || null,
            plan_name: finalPlan.subscriptionTier,
            amount_paise: Math.round(priceUsd * 100),
            currency: String(event?.currency || 'USD').toUpperCase(),
            status: 'completed',
          },
          { onConflict: 'id' }
        )
      }

      return NextResponse.json({
        received: true,
        action: isExpired ? 'expired' : 'granted',
        plan: finalPlan.activePlanId,
      })
    }

    if (REVOKE_EVENTS.has(eventType)) {
      const { error } = await supabase
        .from('profiles')
        .update({
          is_premium: false,
          active_plan_id: 'plan_free',
          subscription_tier: 'Free',
          updated_at: new Date().toISOString(),
        })
        .or(`id.eq.${appUserId},user_id.eq.${appUserId}`)

      if (error) {
        return NextResponse.json({ error: 'Failed to revoke expired subscription' }, { status: 500 })
      }
      return NextResponse.json({ received: true, action: 'revoked' })
    }

    if (SOFT_NOTICE_EVENTS.has(eventType)) {
      // Cancellation / billing issue keeps entitlement until EXPIRATION event per App Store / Play rules
      return NextResponse.json({ received: true, action: 'noted', eventType })
    }

    return NextResponse.json({ received: true, action: 'ignored', eventType })
  } catch (err: any) {
    console.error('[RevenueCat Webhook] Error:', err?.message || err)
    return NextResponse.json({ error: 'Webhook processing error' }, { status: 500 })
  }
}
