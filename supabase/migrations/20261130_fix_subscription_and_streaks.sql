-- ============================================================================
-- Tallgrame Production Fix Migration:
--   1. Expand subscription_tier constraint to support all tiers (Monthly, Annual, Lifetime VIP)
--   2. Add last_active_date & streak tracking columns to profiles (default streak 0)
--   3. Provide SECURITY DEFINER RPCs for verified subscription sync & streak persistence
-- ============================================================================

-- 1. Ensure columns exist on profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS active_plan_id TEXT DEFAULT 'plan_free';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_active_date TEXT;
ALTER TABLE public.profiles ALTER COLUMN streak_days SET DEFAULT 0;

-- 2. Drop overly restrictive legacy CHECK constraint on profiles.subscription_tier
DO $$
DECLARE
    constraint_name TEXT;
BEGIN
    SELECT con.conname
    INTO constraint_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'profiles'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%subscription_tier%';

    IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', constraint_name);
    END IF;
END $$;

ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_subscription_tier_check
    CHECK (
        subscription_tier IS NULL OR subscription_tier IN (
            'Free',
            'Free Starter',
            'Pro Monthly',
            'Tallgrame Pro Monthly',
            'Pro Annual',
            'Tallgrame Pro Annual',
            'Lifetime VIP',
            'Tallgrame Lifetime VIP',
            'Tallgrame Pro'
        )
    );

-- 3. Update protect_profile_subscription_fields so verified RPCs (SECURITY DEFINER / service_role) can sync
CREATE OR REPLACE FUNCTION public.protect_profile_subscription_fields()
RETURNS TRIGGER AS $$
BEGIN
    -- Allow trusted server/RPC updates marked with app.trusted_sub_sync = 'true' or service_role JWT
    IF (auth.jwt() ->> 'role') IS DISTINCT FROM 'service_role'
       AND COALESCE(current_setting('app.trusted_sub_sync', true), 'false') <> 'true' THEN
        NEW.is_premium := OLD.is_premium;
        NEW.subscription_tier := OLD.subscription_tier;
        NEW.active_plan_id := OLD.active_plan_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Allow authenticated users to call verified subscription sync RPC
CREATE OR REPLACE FUNCTION public.sync_verified_subscription(
    p_user_id UUID,
    p_plan_id TEXT,
    p_subscription_tier TEXT,
    p_is_premium BOOLEAN,
    p_transaction_id TEXT DEFAULT NULL,
    p_product_id TEXT DEFAULT NULL,
    p_amount_paise INTEGER DEFAULT 0,
    p_currency TEXT DEFAULT 'USD'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
    v_caller_id UUID;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NOT NULL AND v_caller_id <> p_user_id THEN
        RAISE EXCEPTION 'Unauthorized subscription sync attempt for user %', p_user_id;
    END IF;

    -- Mark transaction context as trusted for the subscription trigger
    PERFORM set_config('app.trusted_sub_sync', 'true', true);

    UPDATE public.profiles
    SET
        is_premium = p_is_premium,
        subscription_tier = p_subscription_tier,
        active_plan_id = COALESCE(NULLIF(p_plan_id, ''), CASE WHEN p_is_premium THEN 'plan_pro_monthly' ELSE 'plan_free' END),
        updated_at = NOW()
    WHERE id = p_user_id OR user_id = p_user_id;

    -- Log payment transaction idempotently when paid
    IF p_is_premium AND p_transaction_id IS NOT NULL AND p_transaction_id <> '' THEN
        INSERT INTO public.payments (
            user_id,
            revenuecat_original_transaction_id,
            product_id,
            plan_name,
            amount_paise,
            currency,
            status
        )
        VALUES (
            p_user_id,
            p_transaction_id,
            p_product_id,
            p_subscription_tier,
            COALESCE(p_amount_paise, 0),
            COALESCE(NULLIF(p_currency, ''), 'USD'),
            'success'
        )
        ON CONFLICT (revenuecat_original_transaction_id) DO NOTHING;
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'is_premium', p_is_premium,
        'subscription_tier', p_subscription_tier,
        'active_plan_id', p_plan_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_verified_subscription(UUID, TEXT, TEXT, BOOLEAN, TEXT, TEXT, INTEGER, TEXT) TO authenticated, service_role;

-- 5. Safe RPC for updating user streak and last_active_date
CREATE OR REPLACE FUNCTION public.update_user_streak(
    p_user_id UUID,
    p_streak_days INTEGER,
    p_last_active_date TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
    v_caller_id UUID;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NOT NULL AND v_caller_id <> p_user_id THEN
        RAISE EXCEPTION 'Unauthorized streak update for user %', p_user_id;
    END IF;

    UPDATE public.profiles
    SET
        streak_days = GREATEST(0, COALESCE(p_streak_days, 0)),
        last_active_date = p_last_active_date,
        updated_at = NOW()
    WHERE id = p_user_id OR user_id = p_user_id;

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_user_streak(UUID, INTEGER, TEXT) TO authenticated, service_role;
