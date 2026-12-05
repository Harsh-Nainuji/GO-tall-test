-- ============================================================================
-- Tallgrame Comprehensive Fix Migration (2026-12-05):
--   1. Auto-provision public.profiles via AFTER INSERT ON auth.users trigger
--      so every mobile signup immediately syncs to Supabase & Admin Panel.
--   2. Support all subscription tiers ('Free', 'Free Starter', 'Pro Monthly',
--      'Pro Annual', 'Lifetime VIP', etc.) on profiles.
--   3. Upgrade sync_verified_subscription RPC to UPSERT profiles even if the row
--      was not yet inserted (e.g., pending email confirmation).
--   4. Provide upsert_onboarding_profile RPC for authenticated onboarding sync.
-- ============================================================================

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS active_plan_id TEXT DEFAULT 'plan_free';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_active_date TEXT;
ALTER TABLE public.profiles ALTER COLUMN streak_days SET DEFAULT 0;

-- Drop overly restrictive legacy CHECK constraint on profiles.subscription_tier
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

-- Protect profile subscription columns against untrusted client tampering while
-- allowing service_role and SECURITY DEFINER RPCs cleanly.
CREATE OR REPLACE FUNCTION public.protect_profile_subscription_fields()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF (auth.jwt() ->> 'role') IS DISTINCT FROM 'service_role'
           AND COALESCE(current_setting('app.trusted_sub_sync', true), 'false') <> 'true' THEN
            NEW.is_premium := OLD.is_premium;
            NEW.subscription_tier := OLD.subscription_tier;
            NEW.active_plan_id := OLD.active_plan_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Auto-create public.profiles whenever a new user signs up in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
    v_display_name TEXT;
    v_gender TEXT;
    v_age INTEGER;
    v_current_height NUMERIC(5, 2);
    v_predicted_height NUMERIC(5, 2);
    v_father_height NUMERIC(5, 2);
    v_mother_height NUMERIC(5, 2);
BEGIN
    PERFORM set_config('app.trusted_sub_sync', 'true', true);

    v_display_name := COALESCE(
        NULLIF(NEW.raw_user_meta_data ->> 'display_name', ''),
        NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
        split_part(COALESCE(NEW.email, ''), '@', 1),
        'Tallgrame User'
    );

    v_gender := CASE
        WHEN LOWER(COALESCE(NEW.raw_user_meta_data ->> 'gender', '')) = 'female' THEN 'Female'
        ELSE 'Male'
    END;

    v_age := CASE
        WHEN (NEW.raw_user_meta_data ->> 'age') ~ '^[0-9]+$'
        THEN GREATEST(10, LEAST(80, (NEW.raw_user_meta_data ->> 'age')::INTEGER))
        ELSE 17
    END;

    v_current_height := CASE
        WHEN (NEW.raw_user_meta_data ->> 'current_height') ~ '^[0-9]+(\.[0-9]+)?$'
        THEN (NEW.raw_user_meta_data ->> 'current_height')::NUMERIC(5, 2)
        ELSE 172.4
    END;

    v_predicted_height := CASE
        WHEN (NEW.raw_user_meta_data ->> 'predicted_height') ~ '^[0-9]+(\.[0-9]+)?$'
        THEN (NEW.raw_user_meta_data ->> 'predicted_height')::NUMERIC(5, 2)
        ELSE 182.0
    END;

    v_father_height := CASE
        WHEN (NEW.raw_user_meta_data ->> 'father_height') ~ '^[0-9]+(\.[0-9]+)?$'
        THEN (NEW.raw_user_meta_data ->> 'father_height')::NUMERIC(5, 2)
        ELSE 178.0
    END;

    v_mother_height := CASE
        WHEN (NEW.raw_user_meta_data ->> 'mother_height') ~ '^[0-9]+(\.[0-9]+)?$'
        THEN (NEW.raw_user_meta_data ->> 'mother_height')::NUMERIC(5, 2)
        ELSE 164.0
    END;

    INSERT INTO public.profiles (
        id,
        user_id,
        email,
        name,
        gender,
        age,
        current_height,
        predicted_height,
        potential_gain,
        father_height,
        mother_height,
        mid_parental_target,
        streak_days,
        subscription_tier,
        is_premium,
        active_plan_id,
        created_at,
        updated_at
    )
    VALUES (
        NEW.id,
        NEW.id,
        NEW.email,
        v_display_name,
        v_gender,
        v_age,
        v_current_height,
        v_predicted_height,
        GREATEST(0, v_predicted_height - v_current_height),
        v_father_height,
        v_mother_height,
        v_predicted_height,
        0,
        'Free',
        FALSE,
        'plan_free',
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        email = COALESCE(EXCLUDED.email, public.profiles.email),
        name = COALESCE(NULLIF(public.profiles.name, ''), EXCLUDED.name),
        updated_at = NOW();

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- Backfill any existing auth.users missing a public.profiles row
DO $$
DECLARE
    u RECORD;
BEGIN
    PERFORM set_config('app.trusted_sub_sync', 'true', true);
    FOR u IN
        SELECT id, email, raw_user_meta_data, created_at
        FROM auth.users au
        WHERE NOT EXISTS (
            SELECT 1 FROM public.profiles p WHERE p.id = au.id OR p.user_id = au.id
        )
    LOOP
        INSERT INTO public.profiles (
            id, user_id, email, name, gender, age, current_height, predicted_height,
            potential_gain, streak_days, subscription_tier, is_premium, active_plan_id, created_at, updated_at
        )
        VALUES (
            u.id,
            u.id,
            u.email,
            COALESCE(NULLIF(u.raw_user_meta_data ->> 'display_name', ''), split_part(COALESCE(u.email, ''), '@', 1), 'Tallgrame User'),
            'Male',
            17,
            172.4,
            182.0,
            9.6,
            0,
            'Free',
            FALSE,
            'plan_free',
            COALESCE(u.created_at, NOW()),
            NOW()
        )
        ON CONFLICT (id) DO NOTHING;
    END LOOP;
END $$;

-- Trusted subscription sync RPC: UPSERTS profile so upgrades & new signups never fail on 0 updated rows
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
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
    v_caller_id UUID;
    v_resolved_plan_id TEXT;
    v_email TEXT;
    v_name TEXT;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NOT NULL AND v_caller_id <> p_user_id THEN
        RAISE EXCEPTION 'Unauthorized subscription sync attempt for user %', p_user_id;
    END IF;

    PERFORM set_config('app.trusted_sub_sync', 'true', true);

    v_resolved_plan_id := COALESCE(
        NULLIF(p_plan_id, ''),
        CASE WHEN p_is_premium THEN 'plan_pro_monthly' ELSE 'plan_free' END
    );

    UPDATE public.profiles
    SET
        is_premium = p_is_premium,
        subscription_tier = p_subscription_tier,
        active_plan_id = v_resolved_plan_id,
        updated_at = NOW()
    WHERE id = p_user_id OR user_id = p_user_id;

    IF NOT FOUND THEN
        SELECT email, COALESCE(NULLIF(raw_user_meta_data ->> 'display_name', ''), split_part(COALESCE(email, ''), '@', 1))
        INTO v_email, v_name
        FROM auth.users
        WHERE id = p_user_id;

        INSERT INTO public.profiles (
            id,
            user_id,
            email,
            name,
            streak_days,
            is_premium,
            subscription_tier,
            active_plan_id,
            updated_at
        )
        VALUES (
            p_user_id,
            p_user_id,
            v_email,
            COALESCE(v_name, 'Tallgrame User'),
            0,
            p_is_premium,
            p_subscription_tier,
            v_resolved_plan_id,
            NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
            is_premium = EXCLUDED.is_premium,
            subscription_tier = EXCLUDED.subscription_tier,
            active_plan_id = EXCLUDED.active_plan_id,
            updated_at = NOW();
    END IF;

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
    ELSIF NOT p_is_premium THEN
        UPDATE public.payments
        SET status = 'downgraded'
        WHERE user_id = p_user_id
          AND status IN ('success', 'completed', 'succeeded');
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'is_premium', p_is_premium,
        'subscription_tier', p_subscription_tier,
        'active_plan_id', v_resolved_plan_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_verified_subscription(UUID, TEXT, TEXT, BOOLEAN, TEXT, TEXT, INTEGER, TEXT) TO anon, authenticated, service_role;
