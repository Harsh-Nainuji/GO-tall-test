import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { verifyServerRequest } from '@/lib/security-auth'

function getServiceSupabase() {
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'https://xoxhmugmtzscmjlbpfuj.supabase.co'
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''

  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })
}

function mapProductToPlan(productId: string | undefined, hintName?: string): {
  isPremium: boolean
  activePlanId: string
  subscriptionTier: string
} {
  const combined = `${productId || ''} ${hintName || ''}`.toLowerCase()
  if (combined.includes('lifetime')) {
    return {
      isPremium: true,
      activePlanId: 'plan_lifetime',
      subscriptionTier: 'Lifetime VIP',
    }
  }
  if (combined.includes('annual') || combined.includes('yearly')) {
    return {
      isPremium: true,
      activePlanId: 'plan_pro_annual',
      subscriptionTier: 'Pro Annual',
    }
  }
  if (combined.includes('monthly')) {
    return {
      isPremium: true,
      activePlanId: 'plan_pro_monthly',
      subscriptionTier: 'Pro Monthly',
    }
  }
  return {
    isPremium: false,
    activePlanId: 'plan_free',
    subscriptionTier: 'Free',
  }
}

async function queryRevenueCatSubscriber(userId: string) {
  const rcKey =
    process.env.REVENUECAT_SECRET_KEY ||
    process.env.REVENUECAT_API_KEY ||
    ''

  // Only RevenueCat REST secret keys (sk_...) can call GET /v1/subscribers securely
  if (!rcKey || rcKey.startsWith('test_') || rcKey.startsWith('goog_') || rcKey.startsWith('appl_')) {
    return null
  }

  try {
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${rcKey}`,
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
      }
    )
    if (!res.ok) return null
    const data = await res.json()
    return data?.subscriber || null
  } catch {
    return null
  }
}

/**
 * GET /api/subscription/sync
 * Verifies the authenticated user's authoritative subscription state across RevenueCat + Supabase
 */
export async function GET(request: Request) {
  const auth = await verifyServerRequest(request)
  if (!auth.authenticated || !auth.userId) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: 401 })
  }

  const supabase = getServiceSupabase()
  const userId = auth.userId

  try {
    const [rcSubscriber, profileRes, paymentRes] = await Promise.all([
      queryRevenueCatSubscriber(userId),
      supabase
        .from('profiles')
        .select('is_premium, subscription_tier, active_plan_id')
        .or(`user_id.eq.${userId},id.eq.${userId}`)
        .maybeSingle(),
      supabase
        .from('payments')
        .select('plan_name, product_id, status, created_at')
        .eq('user_id', userId)
        .in('status', ['success', 'completed', 'succeeded'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

    // 1. Authoritative RevenueCat check if configured with production/REST secret key
    if (rcSubscriber?.entitlements) {
      const now = Date.now()
      const activeEntitlement = Object.values(rcSubscriber.entitlements).find((entry: any) => {
        if (!entry) return false
        const exp = entry.expires_date ? Date.parse(entry.expires_date) : null
        return !exp || exp > now
      }) as any

      if (activeEntitlement) {
        const mapped = mapProductToPlan(
          activeEntitlement.product_identifier,
          profileRes.data?.subscription_tier
        )
        const { data: existingProf } = await supabase
          .from('profiles')
          .select('id')
          .or(`user_id.eq.${userId},id.eq.${userId}`)
          .maybeSingle()

        if (existingProf?.id) {
          await supabase
            .from('profiles')
            .update({
              is_premium: true,
              subscription_tier: mapped.subscriptionTier,
              active_plan_id: mapped.activePlanId,
              updated_at: new Date().toISOString(),
            })
            .eq('id', existingProf.id)
        } else {
          await supabase.from('profiles').upsert({
            id: userId,
            user_id: userId,
            is_premium: true,
            subscription_tier: mapped.subscriptionTier,
            active_plan_id: mapped.activePlanId,
            streak_days: 0,
            updated_at: new Date().toISOString(),
          })
        }

        return NextResponse.json({ ...mapped, source: 'revenuecat' })
      }
    }

    // 2. Fallback to authoritative Supabase profile + verified payment ledger
    if (profileRes.data?.is_premium) {
      return NextResponse.json({
        isPremium: true,
        subscriptionTier: profileRes.data.subscription_tier || 'Pro Monthly',
        activePlanId: profileRes.data.active_plan_id || 'plan_pro_monthly',
        source: 'supabase_profile',
      })
    }

    if (paymentRes.data) {
      const mapped = mapProductToPlan(paymentRes.data.product_id, paymentRes.data.plan_name)
      if (mapped.isPremium) {
        await supabase
          .from('profiles')
          .update({
            is_premium: true,
            subscription_tier: mapped.subscriptionTier,
            active_plan_id: mapped.activePlanId,
            updated_at: new Date().toISOString(),
          })
          .or(`user_id.eq.${userId},id.eq.${userId}`)

        return NextResponse.json({ ...mapped, source: 'supabase_payments' })
      }
    }

    return NextResponse.json({
      isPremium: false,
      subscriptionTier: 'Free',
      activePlanId: 'plan_free',
      source: 'default_free',
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to verify subscription' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/subscription/sync
 * Records and persists a verified purchase transaction server-side using service_role.
 */
export async function POST(request: Request) {
  const auth = await verifyServerRequest(request)
  if (!auth.authenticated || !auth.userId) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => ({}))
  const userId = auth.userId
  const transactionId = typeof body.transactionId === 'string' ? body.transactionId : ''
  const productId = typeof body.productId === 'string' ? body.productId : ''
  const planName = typeof body.planName === 'string' ? body.planName : ''
  const amountPaise = Number(body.amountPaise) || 0
  const currency = typeof body.currency === 'string' ? body.currency : 'USD'

  const mapped = mapProductToPlan(productId, planName)
  const supabase = getServiceSupabase()

  // Verify against RevenueCat REST API if REST secret key is present;
  // in production, never allow unverified client-only paid plan grants without RevenueCat or admin auth.
  const rcSubscriber = await queryRevenueCatSubscriber(userId)
  if (rcSubscriber?.entitlements) {
    const activeEntitlement = Object.values(rcSubscriber.entitlements).find((entry: any) => {
      if (!entry) return false
      const exp = entry.expires_date ? Date.parse(entry.expires_date) : null
      return !exp || exp > Date.now()
    })
    const rcValid = Boolean(activeEntitlement)
    if (!rcValid && mapped.isPremium) {
      return NextResponse.json(
        { error: 'RevenueCat entitlement could not be verified for this subscriber' },
        { status: 403 }
      )
    }
  } else if (
    mapped.isPremium &&
    !auth.isAdmin &&
    process.env.ALLOW_SANDBOX_SUBSCRIPTION_SYNC !== 'true' &&
    process.env.NODE_ENV === 'production'
  ) {
    return NextResponse.json(
      { error: 'Paid subscription verification requires RevenueCat server credentials' },
      { status: 403 }
    )
  }

  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id')
    .or(`user_id.eq.${userId},id.eq.${userId}`)
    .maybeSingle()

  let writeErr: any = null
  if (existingProfile?.id) {
    const { error } = await supabase
      .from('profiles')
      .update({
        is_premium: mapped.isPremium,
        subscription_tier: mapped.subscriptionTier,
        active_plan_id: mapped.activePlanId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existingProfile.id)
    writeErr = error
  } else {
    const { error } = await supabase.from('profiles').upsert({
      id: userId,
      user_id: userId,
      is_premium: mapped.isPremium,
      subscription_tier: mapped.subscriptionTier,
      active_plan_id: mapped.activePlanId,
      streak_days: 0,
      updated_at: new Date().toISOString(),
    })
    writeErr = error
  }

  if (writeErr) {
    return NextResponse.json({ error: writeErr.message }, { status: 500 })
  }

  if (!mapped.isPremium) {
    await supabase
      .from('payments')
      .update({ status: 'downgraded' })
      .eq('user_id', userId)
      .in('status', ['success', 'completed', 'succeeded'])
  }

  if (mapped.isPremium && transactionId) {
    await supabase.from('payments').upsert(
      {
        user_id: userId,
        revenuecat_original_transaction_id: transactionId,
        product_id: productId || null,
        plan_name: mapped.subscriptionTier,
        amount_paise: amountPaise,
        currency,
        status: 'success',
      },
      { onConflict: 'revenuecat_original_transaction_id' }
    )
  }

  return NextResponse.json({ success: true, ...mapped })
}
