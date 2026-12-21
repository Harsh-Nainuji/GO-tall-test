import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { verifyAdminApiToken } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'

function getSupabaseServerClient() {
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'https://xoxhmugmtzscmjlbpfuj.supabase.co'
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  })
}

function normalizeAdminTier(
  rawTier?: string | null,
  activePlanId?: string | null,
  isPremium?: boolean | null
): 'Free' | 'Free Starter' | 'Pro Monthly' | 'Pro Annual' | 'Lifetime VIP' {
  const combined = `${rawTier || ''} ${activePlanId || ''}`.toLowerCase()
  if (combined.includes('lifetime')) return 'Lifetime VIP'
  if (combined.includes('annual') || combined.includes('yearly')) return 'Pro Annual'
  if (combined.includes('monthly')) return 'Pro Monthly'
  if (combined.includes('starter')) return 'Free Starter'
  if (isPremium) return 'Pro Monthly'
  return 'Free'
}

// GET: Load live catalog & CRM data from all Supabase tables
export async function GET(request: Request) {
  if (!verifyAdminApiToken(request)) {
    return NextResponse.json(
      { error: 'Unauthorized: Admin session required' },
      { status: 401 }
    )
  }

  const supabase = getSupabaseServerClient()
  const { searchParams } = new URL(request.url)
  const entity = searchParams.get('entity')

  try {
    const results: Record<string, any> = {}

    // Stretches (Exercises)
    if (!entity || entity === 'stretches') {
      const { data } = await supabase
        .from('stretches')
        .select('*')
        .order('sort_order', { ascending: true })

      if (data && data.length > 0) {
        results.stretches = data.map((s: any) => ({
          id: String(s.id),
          title: s.title,
          category: s.category || 'Height Growth',
          tag: s.tag || 'Axial Traction',
          targetZone: s.target_zone || 'Lumbar Decompression',
          durationSeconds: Number(s.duration_seconds) || 60,
          intensity: s.intensity || 'Beginner',
          clinicalBenefit: s.clinical_benefit || '',
          instructions: Array.isArray(s.instructions)
            ? s.instructions
            : typeof s.instructions === 'string'
              ? [s.instructions]
              : [],
          contraindications: s.contraindications || undefined,
          active: s.active ?? true,
          order: s.sort_order || 1,
          media_url: s.media_url || undefined,
          media_type: s.media_type || undefined,
        }))
      }
    }

    // Workout Categories
    if (!entity || entity === 'categories') {
      const { data } = await supabase
        .from('workout_categories')
        .select('*')
        .order('sort_order', { ascending: true })

      if (data && data.length > 0) {
        results.categories = data.map((c: any) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          icon: c.icon || '🌱',
          description: c.description || '',
          color: c.color || '#06b6d4',
          workoutIds: [],
          active: c.active ?? true,
          order: c.sort_order || 1,
        }))
      }
    }

    // Category Questions
    if (!entity || entity === 'questions') {
      const { data } = await supabase
        .from('category_questions')
        .select('*')
        .order('sort_order', { ascending: true })

      if (data && data.length > 0) {
        results.categoryQuestions = data.map((q: any) => ({
          id: q.id,
          categoryId: q.category_id,
          questionText: q.question_text,
          subtitle: q.subtitle || '',
          options: Array.isArray(q.options) ? q.options : [],
          active: q.active ?? true,
          order: q.sort_order || 1,
        }))
      }
    }

    // Badges / Achievements
    if (!entity || entity === 'badges') {
      const { data } = await supabase
        .from('achievements')
        .select('*')
        .order('created_at', { ascending: true })

      if (data && data.length > 0) {
        results.badges = data.map((b: any) => ({
          id: b.id,
          title: b.title,
          description: b.description,
          icon: b.icon,
          icon_url: b.icon_url,
          category: b.category,
          metricTrigger: b.target_metric,
          targetValue: Number(b.target_value) || 1,
          xpReward: Number(b.xp_reward) || 50,
          tier: b.tier || 'bronze',
          active: b.active ?? true,
          unlockedCount: 0,
        }))
      }
    }

    // Users CRM / Profiles & Supabase Auth Accounts
    if (!entity || entity === 'users') {
      const [profilesRes, authUsersRes] = await Promise.allSettled([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.auth.admin.listUsers({ page: 1, perPage: 1000 }).catch(() => ({ data: { users: [] } })),
      ])

      const profilesData = profilesRes.status === 'fulfilled' ? (profilesRes.value as any)?.data : []
      const profiles = (profilesData && Array.isArray(profilesData)) ? profilesData : []
      const authUsers = (authUsersRes.status === 'fulfilled' && (authUsersRes.value as any)?.data?.users)
        ? (authUsersRes.value as any).data.users
        : []

      const userMap = new Map<string, any>()

      // 1. First add from profiles
      for (const u of profiles) {
        const key = u.id || u.user_id || u.email
        if (key) {
          const normalizedTier = normalizeAdminTier(
            u.subscription_tier || u.subscription_status,
            u.active_plan_id,
            u.is_premium
          )
          userMap.set(key, {
            id: u.id || u.user_id,
            name: u.name || 'Anonymous User',
            email: u.email || 'user@tallgrame.app',
            gender: u.gender || 'Male',
            age: Number(u.age) || 16,
            currentHeight: Number(u.current_height) || 170,
            predictedHeight: Number(u.predicted_height) || 178,
            potentialGain: Number(u.potential_gain) || 8,
            growthPlateStatus: u.growth_plate_status || 'Open (Accelerated)',
            tannerStage: Number(u.tanner_stage) || 2,
            fatherHeight: Number(u.father_height) || 175,
            motherHeight: Number(u.mother_height) || 162,
            midParentalTarget: Number(u.mid_parental_target) || Math.round(((Number(u.father_height) || 175) + (Number(u.mother_height) || 162)) / 2),
            streakDays: Number(u.streak_days) || 0,
            stretchesCompleted: 0,
            nutritionLoggedCount: 0,
            unlockedBadgesCount: 0,
            subscriptionTier: normalizedTier,
            isPremium: normalizedTier !== 'Free' && normalizedTier !== 'Free Starter',
            activePlanId:
              normalizedTier === 'Lifetime VIP'
                ? 'plan_lifetime'
                : normalizedTier === 'Pro Annual'
                ? 'plan_pro_annual'
                : normalizedTier === 'Pro Monthly'
                ? 'plan_pro_monthly'
                : 'plan_free',
            joinDate: u.created_at ? new Date(u.created_at).toISOString().split('T')[0] : '2026-01-01',
            lastActive: u.last_active_date || (u.updated_at ? new Date(u.updated_at).toISOString().split('T')[0] : 'Active today'),
            recentActivity: 'Synced profile',
          })
        }
      }

      // 2. Then merge from auth users (captures anyone signed up via Auth before profile creation)
      for (const au of authUsers) {
        const key = au.id
        const existing =
          userMap.get(key) ||
          Array.from(userMap.values()).find(
            (x) => x.email && au.email && x.email.toLowerCase() === au.email.toLowerCase()
          )
        if (!existing) {
          const fallbackTier = normalizeAdminTier(au.user_metadata?.subscription_tier, null, false)
          userMap.set(key, {
            id: au.id,
            name: au.user_metadata?.display_name || au.user_metadata?.name || au.email?.split('@')[0] || 'App Member',
            email: au.email || 'user@tallgrame.app',
            gender: au.user_metadata?.gender || 'Male',
            age: Number(au.user_metadata?.age) || 16,
            currentHeight: Number(au.user_metadata?.current_height) || 170,
            predictedHeight: Number(au.user_metadata?.predicted_height) || 178,
            potentialGain: Number(au.user_metadata?.potential_gain) || 8,
            growthPlateStatus: 'Open (Accelerated)',
            tannerStage: 3,
            fatherHeight: Number(au.user_metadata?.father_height) || 175,
            motherHeight: Number(au.user_metadata?.mother_height) || 162,
            midParentalTarget: 168.5,
            streakDays: 0,
            stretchesCompleted: 0,
            nutritionLoggedCount: 0,
            unlockedBadgesCount: 0,
            subscriptionTier: fallbackTier,
            isPremium: fallbackTier !== 'Free' && fallbackTier !== 'Free Starter',
            activePlanId: 'plan_free',
            joinDate: au.created_at ? new Date(au.created_at).toISOString().split('T')[0] : '2026-01-01',
            lastActive: 'Registered account',
            recentActivity: 'Signed up in mobile app',
          })
        }
      }

      results.users = Array.from(userMap.values())
    }

    // AI Prompt Chips
    if (!entity || entity === 'ai_chips') {
      const { data: chipsData } = await supabase
        .from('ai_prompt_chips')
        .select('*')
        .order('sort_order', { ascending: true })

      if (chipsData && Array.isArray(chipsData)) {
        results.aiChips = chipsData.map((c: any) => ({
          id: String(c.id),
          label: c.label,
          category: c.category || 'Biometrics',
          prompt: c.prompt,
          presetResponse: c.preset_response,
          clicksCount: Number(c.clicks_count) || 0,
          active: c.active !== false,
          order: Number(c.sort_order) || 1,
        }))
      }
    }

    // Subscription Plans
    if (!entity || entity === 'plans') {
      const { data } = await supabase
        .from('subscription_plans')
        .select('*')
        .order('sort_order', { ascending: true })

      if (data && data.length > 0) {
        results.plans = data.map((p: any) => ({
          id: p.id,
          name: p.name,
          tagline: p.tagline || '',
          priceUsd: Number(p.price_usd) || 0,
          priceInr: Number(p.price_inr) || 0,
          interval: p.interval || 'monthly',
          revenuecatProductId: p.revenuecat_product_id || '',
          badgeLabel: p.badge_label || '',
          badgeColor: p.badge_color || '#0284C7',
          sortOrder: p.sort_order || 1,
          active: p.active ?? true,
          aiChatDailyLimit: p.ai_chat_daily_limit ?? 5,
          maxProgramWeeks: p.max_program_weeks ?? 6,
          canAccessAdvancedStretches: Boolean(p.can_access_advanced_stretches),
          canAccessAiBiomechanicalCalibration: Boolean(p.can_access_ai_biomechanical_calibration),
          canAccessSomatotropinSleepSync: Boolean(p.can_access_somatotropin_sleep_sync),
          canAccessClinicalNutrition: Boolean(p.can_access_clinical_nutrition),
          canAccessPrioritySupport: Boolean(p.can_access_priority_support),
          marketingFeatures: Array.isArray(p.marketing_features) ? p.marketing_features : [],
        }))
      }
    }

    // Revenue & Transactions Ledger
    if (!entity || entity === 'revenue' || entity === 'payments') {
      const { data: paymentsData } = await supabase
        .from('payments')
        .select('*')
        .order('created_at', { ascending: false })

      if (paymentsData && paymentsData.length > 0) {
        results.payments = paymentsData.map((p: any) => ({
          id: p.id,
          userId: p.user_id,
          originalTransactionId: p.revenuecat_original_transaction_id || '',
          productId: p.product_id || '',
          planName: p.plan_name || 'Tallgrame Pro',
          amountPaise: Number(p.amount_paise) || 0,
          currency: p.currency || 'USD',
          status: p.status || 'success',
          createdAt: p.created_at,
        }))
      } else {
        results.payments = []
      }
    }

    return NextResponse.json(results)
  } catch (err: any) {
    console.error('Sync GET error:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST: Upsert data into Supabase tables based on entity type
export async function POST(request: Request) {
  if (!verifyAdminApiToken(request)) {
    return NextResponse.json(
      { error: 'Unauthorized: Admin session required' },
      { status: 401 }
    )
  }

  const supabase = getSupabaseServerClient()

  try {
    const body = await request.json()
    const { entity, items } = body

    if (!entity || !Array.isArray(items)) {
      return NextResponse.json(
        { error: 'Invalid payload: entity and items array required' },
        { status: 400 }
      )
    }

    if (entity === 'stretches') {
      const rows = items.map((s: any, idx: number) => {
        const rawNum = parseInt(String(s.id).replace(/\D/g, ''), 10)
        const numId = !isNaN(rawNum) && rawNum > 0 && rawNum <= 2147483647 ? rawNum : idx + 100
        return {
          id: numId,
          title: s.title,
          category: s.category || 'Height Growth',
          tag: s.tag || 'Axial Traction',
          target_zone: s.targetZone || 'Lumbar Decompression',
          duration_seconds: Math.round(Number(s.durationSeconds) || 60),
          intensity: s.intensity || 'Beginner',
          clinical_benefit: s.clinicalBenefit || '',
          instructions: s.instructions || [],
          contraindications: s.contraindications || null,
          media_type: s.media_type || (s.media_url?.includes('.mp4') ? 'video' : 'image'),
          media_url: s.media_url || null,
          active: s.active !== false,
          sort_order: s.order || idx + 1,
        }
      })

      const { error } = await supabase.from('stretches').upsert(rows, { onConflict: 'id' })
      if (error) throw error
    } else if (entity === 'categories') {
      const rows = items.map((c: any, idx: number) => ({
        id: c.id || `cat-${idx + 1}`,
        name: c.name,
        slug: c.slug || c.name.toLowerCase().replace(/[^a-z0-9]/g, '-'),
        icon: c.icon || '🌱',
        description: c.description || '',
        color: c.color || '#06b6d4',
        active: c.active !== false,
        sort_order: c.order || idx + 1,
      }))

      const { error } = await supabase.from('workout_categories').upsert(rows, { onConflict: 'id' })
      if (error) throw error
    } else if (entity === 'questions') {
      const rows = items.map((q: any, idx: number) => ({
        id: q.id || `cq-${idx + 1}`,
        category_id: q.categoryId,
        question_text: q.questionText,
        subtitle: q.subtitle || '',
        options: q.options || [],
        active: q.active !== false,
        sort_order: q.order || idx + 1,
      }))

      const { error } = await supabase.from('category_questions').upsert(rows, { onConflict: 'id' })
      if (error) throw error
    } else if (entity === 'badges') {
      const rows = items.map((b: any, idx: number) => ({
        id: b.id || `badge-${idx + 1}`,
        title: b.title,
        description: b.description,
        icon: b.icon,
        icon_url: b.icon_url,
        category: b.category || 'stretches',
        target_metric: b.metricTrigger || 'streak_days',
        target_value: Math.round(Number(b.targetValue) || 1),
        xp_reward: Math.round(Number(b.xpReward) || 50),
        tier: b.tier || 'bronze',
        active: b.active !== false,
      }))

      const { error } = await supabase.from('achievements').upsert(rows, { onConflict: 'id' })
      if (error) throw error
    } else if (entity === 'plans') {
      const rows = items.map((p: any, idx: number) => ({
        id: p.id || `plan_${idx + 1}`,
        name: p.name,
        tagline: p.tagline || '',
        price_usd: Number(p.priceUsd) || 0,
        price_inr: Number(p.priceInr) || 0,
        interval: p.interval || 'monthly',
        revenuecat_product_id: p.revenuecatProductId || null,
        badge_label: p.badgeLabel || null,
        badge_color: p.badgeColor || '#0284C7',
        sort_order: Number(p.sortOrder) || idx + 1,
        active: p.active !== false,
        ai_chat_daily_limit: Number(p.aiChatDailyLimit) ?? 5,
        max_program_weeks: Number(p.maxProgramWeeks) ?? 6,
        can_access_advanced_stretches: Boolean(p.canAccessAdvancedStretches),
        can_access_ai_biomechanical_calibration: Boolean(p.canAccessAiBiomechanicalCalibration),
        can_access_somatotropin_sleep_sync: Boolean(p.canAccessSomatotropinSleepSync),
        can_access_clinical_nutrition: Boolean(p.canAccessClinicalNutrition),
        can_access_priority_support: Boolean(p.canAccessPrioritySupport),
        marketing_features: Array.isArray(p.marketingFeatures) ? p.marketingFeatures : [],
        updated_at: new Date().toISOString(),
      }))

      const { error } = await supabase.from('subscription_plans').upsert(rows, { onConflict: 'id' })
      if (error) throw error
    } else if (entity === 'users') {
      const rows = items.map((u: any) => {
        const tier = normalizeAdminTier(u.subscriptionTier, u.activePlanId, u.isPremium)
        const isPrem = tier !== 'Free' && tier !== 'Free Starter'
        const activePlanId =
          tier === 'Lifetime VIP'
            ? 'plan_lifetime'
            : tier === 'Pro Annual'
            ? 'plan_pro_annual'
            : tier === 'Pro Monthly'
            ? 'plan_pro_monthly'
            : 'plan_free'
        return {
          id: u.id,
          user_id: u.id,
          email: u.email,
          name: u.name,
          gender: u.gender,
          age: u.age,
          current_height: u.currentHeight,
          father_height: u.fatherHeight,
          mother_height: u.motherHeight,
          tanner_stage: u.tannerStage,
          growth_plate_status: u.growthPlateStatus,
          predicted_height: u.predictedHeight,
          potential_gain: u.potentialGain,
          streak_days: Number(u.streakDays) || 0,
          subscription_tier: tier,
          is_premium: isPrem,
          active_plan_id: activePlanId,
          updated_at: new Date().toISOString(),
        }
      })

      const { error } = await supabase.from('profiles').upsert(rows, { onConflict: 'id' })
      if (error) throw error
    } else if (entity === 'ai_chips') {
      const rows = items.map((c: any, idx: number) => ({
        id: String(c.id || `chip-${idx + 1}`),
        label: String(c.label || '').trim(),
        category: String(c.category || 'Biometrics'),
        prompt: String(c.prompt || '').trim(),
        preset_response: String(c.presetResponse || '').trim(),
        clicks_count: Number(c.clicksCount) || 0,
        active: c.active !== false,
        sort_order: Number(c.order) || idx + 1,
        updated_at: new Date().toISOString(),
      }))

      const { error } = await supabase.from('ai_prompt_chips').upsert(rows, { onConflict: 'id' })
      if (error) throw error
    }

    return NextResponse.json({ success: true, count: items.length })
  } catch (err: any) {
    console.error('Sync POST error:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// DELETE: Delete an item from Supabase tables based on entity type and id
export async function DELETE(request: Request) {
  if (!verifyAdminApiToken(request)) {
    return NextResponse.json(
      { error: 'Unauthorized: Admin session required' },
      { status: 401 }
    )
  }

  const supabase = getSupabaseServerClient()
  const { searchParams } = new URL(request.url)
  const entity = searchParams.get('entity')
  const id = searchParams.get('id')

  if (!entity || !id) {
    return NextResponse.json(
      { error: 'Missing entity or id query parameter' },
      { status: 400 }
    )
  }

  try {
    let tableName = ''
    let idColumn = 'id'
    let idValue: any = id

    switch (entity) {
      case 'stretches':
        tableName = 'stretches'
        idValue = parseInt(String(id).replace(/\D/g, ''), 10) || id
        break
      case 'categories':
        tableName = 'workout_categories'
        break
      case 'questions':
        tableName = 'category_questions'
        break
      case 'badges':
        tableName = 'achievements'
        break
      case 'ai_chips':
        tableName = 'ai_prompt_chips'
        break
      case 'plans':
        tableName = 'subscription_plans'
        break
      case 'users': {
        // Cascade delete all child records and auth user
        // 1. Fetch user profile to get user_id and profile id
        const { data: profile } = await supabase
          .from('profiles')
          .select('id, user_id')
          .or(`id.eq.${id},user_id.eq.${id}`)
          .maybeSingle()

        const profileId = profile?.id || id
        const authUserId = profile?.user_id || (id.length === 36 ? id : null)

        // 2. Cascade delete records from all user-related tables
        await Promise.allSettled([
          authUserId ? supabase.from('payments').delete().eq('user_id', authUserId) : Promise.resolve(),
          profileId ? supabase.from('payments').delete().eq('user_id', profileId) : Promise.resolve(),
          authUserId ? supabase.from('user_todos').delete().eq('user_id', authUserId) : Promise.resolve(),
          profileId ? supabase.from('user_todos').delete().eq('user_id', profileId) : Promise.resolve(),
          authUserId ? supabase.from('user_achievements').delete().eq('user_id', authUserId) : Promise.resolve(),
          profileId ? supabase.from('user_achievements').delete().eq('user_id', profileId) : Promise.resolve(),
          authUserId ? supabase.from('meals').delete().eq('user_id', authUserId) : Promise.resolve(),
          profileId ? supabase.from('meals').delete().eq('user_id', profileId) : Promise.resolve(),
          authUserId ? supabase.from('sleep_logs').delete().eq('user_id', authUserId) : Promise.resolve(),
          profileId ? supabase.from('sleep_logs').delete().eq('user_id', profileId) : Promise.resolve(),
          authUserId ? supabase.from('daily_logs').delete().eq('user_id', authUserId) : Promise.resolve(),
          profileId ? supabase.from('daily_logs').delete().eq('user_id', profileId) : Promise.resolve(),
          supabase.from('profiles').delete().or(`id.eq.${profileId}${authUserId ? `,user_id.eq.${authUserId}` : ''}`),
        ])

        // 3. Delete from Supabase Auth admin so the user is completely eradicated
        if (authUserId) {
          try {
            await supabase.auth.admin.deleteUser(authUserId)
          } catch (authErr) {
            console.warn('[Sync API] Could not delete from auth.users (user may not be an auth UUID):', authErr)
          }
        }

        return NextResponse.json({ success: true, deleted: id, purgedCascade: true })
      }
      default:
        return NextResponse.json({ error: 'Unsupported entity' }, { status: 400 })
    }

    const { error } = await supabase.from(tableName).delete().eq(idColumn, idValue)
    if (error) throw error

    return NextResponse.json({ success: true, deleted: id })
  } catch (err: any) {
    console.error('Sync DELETE error:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
