-- ============================================================================
-- Tallgrame Full Audit Migration (2026-12-18):
--   1. Shared food catalog + personal food log metadata on public.meals
--   2. Duplicate-safe add_shared_food_item() RPC for user-contributed foods
--   3. Concurrency-safe (FOR UPDATE) check_user_ai_quota & consume_user_ai_quota
--   4. Ensure ai_prompt_chips table exists for Admin <-> Mobile prompt sync
-- ============================================================================

-- 1. Extend public.meals for shared catalog vs. personal food logs + quantities/units
ALTER TABLE public.meals
    ADD COLUMN IF NOT EXISTS logged_date TEXT,
    ADD COLUMN IF NOT EXISTS quantity NUMERIC(8, 2) DEFAULT 1,
    ADD COLUMN IF NOT EXISTS base_quantity NUMERIC(8, 2) DEFAULT 1,
    ADD COLUMN IF NOT EXISTS unit_label TEXT DEFAULT 'serving',
    ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'admin',
    ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS normalized_name TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Backfill normalized_name for existing shared foods
UPDATE public.meals
SET normalized_name = LOWER(
    REGEXP_REPLACE(
        REGEXP_REPLACE(TRIM(name), '[^a-zA-Z0-9\s]+', '', 'g'),
        '\s+', ' ', 'g'
    )
)
WHERE user_id IS NULL AND normalized_name IS NULL;

CREATE INDEX IF NOT EXISTS idx_meals_shared_norm_name
    ON public.meals (normalized_name)
    WHERE user_id IS NULL AND active = TRUE;

CREATE INDEX IF NOT EXISTS idx_meals_user_logged_date
    ON public.meals (user_id, logged_date);

-- Ensure users can SELECT/INSERT/UPDATE/DELETE their own personal meals
DROP POLICY IF EXISTS "Users can manage own meals" ON public.meals;
CREATE POLICY "Users can manage own meals"
ON public.meals
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Public can view active preset meals" ON public.meals;
CREATE POLICY "Public can view active preset meals"
ON public.meals
FOR SELECT
USING (active = TRUE AND user_id IS NULL);

-- 2. Duplicate-safe RPC for authenticated users to contribute a missing food to the shared catalog
CREATE OR REPLACE FUNCTION public.add_shared_food_item(
    p_name TEXT,
    p_serving_size TEXT,
    p_base_quantity NUMERIC DEFAULT 1,
    p_unit_label TEXT DEFAULT 'serving',
    p_category TEXT DEFAULT 'High Protein',
    p_calories INTEGER DEFAULT 0,
    p_protein NUMERIC DEFAULT 0,
    p_carbs NUMERIC DEFAULT 0,
    p_fat NUMERIC DEFAULT 0,
    p_source TEXT DEFAULT 'user',
    p_clinical_rationale TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
    v_caller UUID;
    v_clean_name TEXT;
    v_norm TEXT;
    v_singular_norm TEXT;
    v_existing RECORD;
    v_new_id TEXT;
    v_safe_source TEXT;
    v_safe_base NUMERIC(8, 2);
BEGIN
    v_caller := auth.uid();
    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'Authentication required to add a shared food item';
    END IF;

    v_clean_name := TRIM(COALESCE(p_name, ''));
    IF LENGTH(v_clean_name) < 2 OR LENGTH(v_clean_name) > 120 THEN
        RAISE EXCEPTION 'Food name must be between 2 and 120 characters';
    END IF;

    IF p_calories IS NULL OR p_calories < 0 OR p_calories > 5000 THEN
        RAISE EXCEPTION 'Calories must be between 0 and 5000 kcal';
    END IF;

    IF COALESCE(p_protein, 0) < 0 OR COALESCE(p_protein, 0) > 500
       OR COALESCE(p_carbs, 0) < 0 OR COALESCE(p_carbs, 0) > 500
       OR COALESCE(p_fat, 0) < 0 OR COALESCE(p_fat, 0) > 500 THEN
        RAISE EXCEPTION 'Macronutrients must be between 0 and 500 grams';
    END IF;

    v_safe_base := GREATEST(0.01, LEAST(10000, COALESCE(p_base_quantity, 1)));
    v_safe_source := CASE WHEN p_source IN ('user', 'ai_estimate') THEN p_source ELSE 'user' END;

    v_norm := LOWER(
        REGEXP_REPLACE(
            REGEXP_REPLACE(v_clean_name, '[^a-zA-Z0-9\s]+', '', 'g'),
            '\s+', ' ', 'g'
        )
    );
    v_singular_norm := REGEXP_REPLACE(v_norm, '(es|s)$', '');

    -- Check for existing active shared catalog item (exact, normalized, or simple plural variant)
    SELECT *
    INTO v_existing
    FROM public.meals
    WHERE user_id IS NULL
      AND active = TRUE
      AND (
          normalized_name = v_norm
          OR normalized_name = v_singular_norm
          OR REGEXP_REPLACE(COALESCE(normalized_name, ''), '(es|s)$', '') = v_singular_norm
          OR LOWER(TRIM(name)) = LOWER(v_clean_name)
      )
    ORDER BY is_verified DESC, created_at ASC
    LIMIT 1;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'duplicate', TRUE,
            'food', jsonb_build_object(
                'id', v_existing.id,
                'name', v_existing.name,
                'serving_size', v_existing.serving_size,
                'base_quantity', COALESCE(v_existing.base_quantity, 1),
                'unit_label', COALESCE(v_existing.unit_label, 'serving'),
                'category', v_existing.category,
                'calories', v_existing.calories,
                'protein', v_existing.protein,
                'carbs', v_existing.carbs,
                'fat', v_existing.fat,
                'is_verified', COALESCE(v_existing.is_verified, TRUE),
                'source', COALESCE(v_existing.source, 'admin'),
                'clinical_rationale', v_existing.clinical_rationale
            )
        );
    END IF;

    v_new_id := 'food-' || EXTRACT(EPOCH FROM NOW())::BIGINT::TEXT || '-' || SUBSTR(MD5(v_clean_name || v_caller::TEXT), 1, 6);

    INSERT INTO public.meals (
        id,
        user_id,
        created_by,
        name,
        normalized_name,
        serving_size,
        base_quantity,
        unit_label,
        category,
        calories,
        protein,
        carbs,
        fat,
        calcium,
        zinc,
        vitamin_d3,
        clinical_rationale,
        source,
        is_verified,
        active,
        created_at,
        updated_at
    )
    VALUES (
        v_new_id,
        NULL,
        v_caller,
        v_clean_name,
        v_norm,
        COALESCE(NULLIF(TRIM(p_serving_size), ''), v_safe_base::TEXT || ' ' || COALESCE(NULLIF(TRIM(p_unit_label), ''), 'serving')),
        v_safe_base,
        COALESCE(NULLIF(TRIM(p_unit_label), ''), 'serving'),
        COALESCE(NULLIF(TRIM(p_category), ''), 'High Protein'),
        ROUND(p_calories),
        ROUND(COALESCE(p_protein, 0)::NUMERIC, 1),
        ROUND(COALESCE(p_carbs, 0)::NUMERIC, 1),
        ROUND(COALESCE(p_fat, 0)::NUMERIC, 1),
        0,
        0,
        0,
        COALESCE(NULLIF(TRIM(p_clinical_rationale), ''), CASE WHEN v_safe_source = 'ai_estimate' THEN 'AI-estimated community food' ELSE 'Community-contributed food' END),
        v_safe_source,
        FALSE,
        TRUE,
        NOW(),
        NOW()
    );

    RETURN jsonb_build_object(
        'duplicate', FALSE,
        'food', jsonb_build_object(
            'id', v_new_id,
            'name', v_clean_name,
            'serving_size', COALESCE(NULLIF(TRIM(p_serving_size), ''), v_safe_base::TEXT || ' ' || COALESCE(NULLIF(TRIM(p_unit_label), ''), 'serving')),
            'base_quantity', v_safe_base,
            'unit_label', COALESCE(NULLIF(TRIM(p_unit_label), ''), 'serving'),
            'category', COALESCE(NULLIF(TRIM(p_category), ''), 'High Protein'),
            'calories', ROUND(p_calories),
            'protein', ROUND(COALESCE(p_protein, 0)::NUMERIC, 1),
            'carbs', ROUND(COALESCE(p_carbs, 0)::NUMERIC, 1),
            'fat', ROUND(COALESCE(p_fat, 0)::NUMERIC, 1),
            'is_verified', FALSE,
            'source', v_safe_source,
            'clinical_rationale', COALESCE(NULLIF(TRIM(p_clinical_rationale), ''), CASE WHEN v_safe_source = 'ai_estimate' THEN 'AI-estimated community food' ELSE 'Community-contributed food' END)
        )
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.add_shared_food_item(TEXT, TEXT, NUMERIC, TEXT, TEXT, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT) TO authenticated, service_role;

-- 3. Fix & harden check_user_ai_quota / consume_user_ai_quota (id OR user_id match + FOR UPDATE race guard)
CREATE OR REPLACE FUNCTION public.check_user_ai_quota(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
    v_caller_id UUID;
    v_plan_id TEXT;
    v_plan_name TEXT;
    v_daily_limit INTEGER := 5;
    v_current_count INTEGER := 0;
    v_window_start BIGINT := 0;
    v_now_epoch BIGINT;
    v_window_duration_ms BIGINT := 86400000;
    v_remaining INTEGER;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NOT NULL AND v_caller_id != p_user_id THEN
        RAISE EXCEPTION 'Unauthorized: Caller % cannot access quota for user %', v_caller_id, p_user_id;
    END IF;

    v_now_epoch := (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT;

    SELECT
        COALESCE(p.active_plan_id, 'plan_free'),
        COALESCE(p.ai_questions_used, 0),
        COALESCE(p.ai_window_start, 0),
        COALESCE(sp.ai_chat_daily_limit, 5),
        COALESCE(sp.name, 'Free Starter')
    INTO v_plan_id, v_current_count, v_window_start, v_daily_limit, v_plan_name
    FROM public.profiles p
    LEFT JOIN public.subscription_plans sp ON sp.id = p.active_plan_id
    WHERE p.user_id = p_user_id OR p.id = p_user_id
    LIMIT 1;

    IF NOT FOUND THEN
        SELECT COALESCE(sp.ai_chat_daily_limit, 5), COALESCE(sp.name, 'Free Starter')
        INTO v_daily_limit, v_plan_name
        FROM public.subscription_plans sp
        WHERE sp.id = 'plan_free'
        LIMIT 1;

        RETURN jsonb_build_object(
            'allowed', TRUE,
            'limit', COALESCE(v_daily_limit, 5),
            'used', 0,
            'remaining', COALESCE(v_daily_limit, 5),
            'plan_name', COALESCE(v_plan_name, 'Free Starter'),
            'plan_id', 'plan_free',
            'window_start', 0,
            'reset_countdown', 'Ready'
        );
    END IF;

    IF v_window_start = 0 OR (v_now_epoch - v_window_start) >= v_window_duration_ms THEN
        v_current_count := 0;
    END IF;

    IF v_daily_limit = -1 THEN
        v_remaining := 9999;
    ELSE
        v_remaining := GREATEST(0, v_daily_limit - v_current_count);
    END IF;

    RETURN jsonb_build_object(
        'allowed', (v_daily_limit = -1 OR v_remaining > 0),
        'limit', v_daily_limit,
        'used', v_current_count,
        'remaining', v_remaining,
        'plan_name', v_plan_name,
        'plan_id', v_plan_id,
        'window_start', v_window_start,
        'reset_countdown', CASE
            WHEN v_window_start > 0 AND (v_now_epoch - v_window_start) < v_window_duration_ms THEN
                LPAD(((v_window_duration_ms - (v_now_epoch - v_window_start)) / 3600000)::TEXT, 2, '0') || 'h ' ||
                LPAD(((((v_window_duration_ms - (v_now_epoch - v_window_start)) % 3600000) / 60000))::TEXT, 2, '0') || 'm'
            ELSE 'Ready'
        END
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_user_ai_quota(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
    v_caller_id UUID;
    v_profile_pk UUID;
    v_plan_id TEXT;
    v_daily_limit INTEGER := 5;
    v_current_count INTEGER := 0;
    v_window_start BIGINT := 0;
    v_now_epoch BIGINT;
    v_window_duration_ms BIGINT := 86400000;
    v_remaining INTEGER;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NOT NULL AND v_caller_id != p_user_id THEN
        RAISE EXCEPTION 'Unauthorized: Caller % cannot consume quota for user %', v_caller_id, p_user_id;
    END IF;

    v_now_epoch := (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT;

    -- Lock the profile row FOR UPDATE to prevent concurrent race conditions
    SELECT
        p.id,
        COALESCE(p.active_plan_id, 'plan_free'),
        COALESCE(p.ai_questions_used, 0),
        COALESCE(p.ai_window_start, 0)
    INTO v_profile_pk, v_plan_id, v_current_count, v_window_start
    FROM public.profiles p
    WHERE p.user_id = p_user_id OR p.id = p_user_id
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile not found for user %', p_user_id;
    END IF;

    SELECT COALESCE(sp.ai_chat_daily_limit, 5)
    INTO v_daily_limit
    FROM public.subscription_plans sp
    WHERE sp.id = v_plan_id
    LIMIT 1;

    v_daily_limit := COALESCE(v_daily_limit, 5);

    IF v_window_start = 0 OR (v_now_epoch - v_window_start) >= v_window_duration_ms THEN
        v_window_start := v_now_epoch;
        v_current_count := 1;
    ELSE
        IF v_daily_limit != -1 AND v_current_count >= v_daily_limit THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error', 'Daily AI quota exhausted',
                'limit', v_daily_limit,
                'used', v_current_count,
                'remaining', 0,
                'window_start', v_window_start
            );
        END IF;
        v_current_count := v_current_count + 1;
    END IF;

    UPDATE public.profiles
    SET
        ai_questions_used = v_current_count,
        ai_window_start = v_window_start,
        updated_at = NOW()
    WHERE id = v_profile_pk;

    IF v_daily_limit = -1 THEN
        v_remaining := 9999;
    ELSE
        v_remaining := GREATEST(0, v_daily_limit - v_current_count);
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'limit', v_daily_limit,
        'used', v_current_count,
        'remaining', v_remaining,
        'window_start', v_window_start
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_user_ai_quota(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consume_user_ai_quota(UUID) TO authenticated, service_role;

-- 4. Ensure ai_prompt_chips table exists for Admin <-> Mobile live chip sync
CREATE TABLE IF NOT EXISTS public.ai_prompt_chips (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Biometrics',
    prompt TEXT NOT NULL,
    preset_response TEXT NOT NULL,
    clicks_count INTEGER DEFAULT 0,
    active BOOLEAN DEFAULT TRUE,
    sort_order INTEGER DEFAULT 1,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.ai_prompt_chips ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active ai prompt chips" ON public.ai_prompt_chips;
CREATE POLICY "Public can view active ai prompt chips"
ON public.ai_prompt_chips
FOR SELECT
USING (active = TRUE);

-- Tighten subscription sync RPC so anonymous unauthenticated callers cannot call it directly
REVOKE EXECUTE ON FUNCTION public.sync_verified_subscription(UUID, TEXT, TEXT, BOOLEAN, TEXT, TEXT, INTEGER, TEXT) FROM anon;
