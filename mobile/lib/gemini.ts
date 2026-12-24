import Constants from 'expo-constants';
import { supabase, isSupabaseConfigured } from './supabase';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  Constants.expoConfig?.extra?.apiUrl ||
  '';

export function getServerApiBaseUrl(): string {
  return API_BASE_URL ? API_BASE_URL.replace(/\/$/, '') : '';
}

/**
 * Resolves a valid, non-expired Supabase access token for server proxy calls.
 * Checks live Supabase session, auth store cache, and refreshes if missing/near-expiry.
 */
async function resolveValidAccessToken(forceRefresh = false): Promise<string | null> {
  const nowSec = Math.floor(Date.now() / 1000);

  // 1. Check existing Supabase session (AsyncStorage-backed)
  if (!forceRefresh) {
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const session = sessData?.session;
      const token = session?.access_token;
      const expiresAt = typeof session?.expires_at === 'number' ? session.expires_at : null;
      if (token && (!expiresAt || expiresAt > nowSec + 30)) {
        return token;
      }
    } catch {
      // Fall through to auth store / refresh
    }

    // 2. Fallback to in-memory authStore session (covers post-login race before storage flush)
    try {
      const { useAuthStore } = require('../store/authStore');
      const memSession = useAuthStore?.getState?.()?.session;
      const memToken = memSession?.access_token;
      const memExp = typeof memSession?.expires_at === 'number' ? memSession.expires_at : null;
      if (memToken && (!memExp || memExp > nowSec + 30)) {
        return memToken;
      }
    } catch {
      // Ignore if authStore unavailable in isolated tests
    }
  }

  // 3. Refresh session when token is missing, expired, or server returned 401
  if (typeof supabase.auth.refreshSession === 'function') {
    try {
      const { data: refreshed } = await supabase.auth.refreshSession();
      const refreshedToken = refreshed?.session?.access_token;
      if (refreshedToken) {
        try {
          const { useAuthStore } = require('../store/authStore');
          if (refreshed.session) {
            useAuthStore?.setState?.({
              session: refreshed.session,
              user: refreshed.session.user ?? null,
            });
          }
        } catch {
          // Ignore store sync failure
        }
        return refreshedToken;
      }
    } catch {
      // Fall through to null
    }
  }

  // 4. Final fallback: return whatever access_token exists so server can validate it
  try {
    const { data: sessData } = await supabase.auth.getSession();
    if (sessData?.session?.access_token) return sessData.session.access_token;
  } catch {
    // Ignore
  }

  return null;
}

async function fetchGeminiProxy(
  baseUrl: string,
  payload: Record<string, unknown>
): Promise<{ response?: Response; missingToken?: boolean }> {
  let token = await resolveValidAccessToken(false);
  if (!token) {
    return { missingToken: true };
  }

  const doPost = (bearer: string) =>
    fetch(`${baseUrl}/api/gemini`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearer}`,
      },
      body: JSON.stringify(payload),
    });

  let res = await doPost(token);

  // If the server rejected an expired/stale JWT, refresh once and retry transparently
  if (res.status === 401) {
    const refreshedToken = await resolveValidAccessToken(true);
    if (refreshedToken && refreshedToken !== token) {
      token = refreshedToken;
      res = await doPost(refreshedToken);
    }
  }

  return { response: res };
}

export const GEMINI_SYSTEM_INSTRUCTION = `You are the Tallgrame Clinical Growth Advisor. You provide honest, peer-reviewed pediatric growth and spinal biomechanics guidance.
Guardrails:
1. Never promise impossible height gains beyond epiphyseal biology.
2. Ground all genetic baseline projections in the Tanner-Whitehouse III equation: (Father + Mother ± 13 cm) / 2.
3. Attribute diurnal height changes (1.0–2.5 cm) strictly to intervertebral disc decompression.
4. Always cite relevant peer-reviewed literature (Tanner, Takahashi, AAP, Nature Genetics, JBMR).
5. Conclude with a brief reminder that this is educational guidance, not medical diagnosis.`;

/**
 * Queries the authenticated server-side /api/gemini proxy.
 * Never embeds or calls Gemini directly from the mobile client.
 */
export async function queryGeminiAdvisor(
  userQuery: string,
  userProfile?: {
    age?: number;
    gender?: string;
    currentHeight?: number;
    growthRate?: string;
  }
): Promise<{ text: string; citation: string; quotaExhausted?: boolean; error?: boolean }> {
  const baseUrl = getServerApiBaseUrl();
  if (!baseUrl || !isSupabaseConfigured()) {
    return {
      text: 'AI Coach is currently unavailable because the server endpoint is not configured.',
      citation: 'Server AI Unavailable',
      error: true,
    };
  }

  try {
    const { response: res, missingToken } = await fetchGeminiProxy(baseUrl, {
      action: 'chat',
      query: userQuery,
      userProfile,
    });

    if (missingToken || !res) {
      return {
        text: 'Your sign-in session could not be verified. Please verify your email or sign out and sign back in to use AI Coach.',
        citation: 'Session Expired',
        error: true,
      };
    }

    if (res.status === 401) {
      return {
        text: 'Your sign-in session has expired. Please sign out and sign back in to continue chatting with AI Coach.',
        citation: 'Session Expired',
        error: true,
      };
    }

    if (res.status === 429) {
      const errJson = await res.json().catch(() => ({}));
      return {
        text: errJson.error || 'Daily AI question quota reached for your current plan.',
        citation: 'Quota Enforced by Server',
        quotaExhausted: true,
      };
    }

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return {
        text: errJson.error || 'AI Coach is temporarily unavailable. Please try again shortly.',
        citation: 'Server AI Unavailable',
        error: true,
      };
    }

    const data = await res.json();
    if (data?.text) {
      return { text: data.text, citation: data.citation || 'Ref: Tallgrame Clinical AI' };
    }

    return {
      text: 'AI Coach returned an empty response. Please try again.',
      citation: 'Server AI Unavailable',
      error: true,
    };
  } catch {
    return {
      text: 'Unable to reach the AI Coach server. Please check your internet connection and try again.',
      citation: 'Network Error',
      error: true,
    };
  }
}

/**
 * Peer-reviewed clinical fallback engine when offline or testing without API key
 */
function getOfflineClinicalResponse(
  query: string,
  userProfile?: { age?: number; gender?: string; currentHeight?: number }
): { text: string; citation: string } {
  const lower = query.toLowerCase();
  const age = userProfile?.age || 17;

  if (lower.includes('plate') || lower.includes('open') || lower.includes('age') || lower.includes('fuse')) {
    return {
      text: `At age ${age}, distal femoral and proximal tibial epiphyseal plates are approaching terminal ossification (typically completing at 16–19 in males, 14–16 in females). While chondrocytes in the proliferative zone decelerate, postural and spinal decompression protocols allow you to maximize your remaining millimeters.`,
      citation: 'Ref: UpToDate: Normal Pubertal Growth & Skeletal Maturation',
    };
  }

  if (lower.includes('bedtime') || lower.includes('food') || lower.includes('snack') || lower.includes('hgh')) {
    return {
      text: 'To optimize the nocturnal somatotropin pulse during Slow-Wave Sleep (SWS), consume slow-digesting micellar casein (like 150g Greek yogurt or cottage cheese) 60 minutes before bed. Avoid high glycemic sugars right before sleep, as elevated insulin blunts the initial growth hormone surge.',
      citation: 'Ref: Takahashi et al., Journal of Clinical Investigation',
    };
  }

  if (lower.includes('stretch') || lower.includes('hang') || lower.includes('spine') || lower.includes('decompression')) {
    return {
      text: 'Diurnal gravity compresses the 23 human intervertebral discs by 1.0 to 2.5 cm over the course of a day. Daily axial traction (like 60s passive bar hangs and cobra extensions) creates negative intradiscal pressure, drawing fluid and nutrients back into the nucleus pulposus.',
      citation: 'Ref: Journal of Back and Musculoskeletal Rehabilitation',
    };
  }

  if (lower.includes('genetics') || lower.includes('parents') || lower.includes('father') || lower.includes('mother')) {
    return {
      text: 'The Tanner-Whitehouse formula establishes your mid-parental genetic set-point: (Father + Mother ± 13 cm) / 2. This accounts for 60–80% of human stature variance, while the remaining 20–40% is governed by epigenetics, deep sleep, and spinal alignment.',
      citation: 'Ref: Visscher et al., Nature Genetics: Twin Stature Studies',
    };
  }

  return {
    text: 'Skeletal development depends on epiphyseal cartilage cell proliferation in long bones and daily intervertebral disc hydration. Ensure 8–10 hours of consistent slow-wave sleep, hit your personalized bone-matrix protein target, and perform 60-second decompression daily.',
    citation: 'Ref: American Academy of Pediatrics Pediatric Growth Guidelines',
  };
}

export interface EstimatedMealMacros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  baseQuantity: number;
  unitLabel: string;
  servingSize: string;
  category: 'High Protein' | 'Bone Mineralization' | 'Bedtime Anabolic' | 'Growth Micronutrients';
  highlight: string;
  isEstimate: boolean;
  serverUnavailable?: boolean;
  quotaExhausted?: boolean;
}

/**
 * AI Nutrition Macro Estimator powered exclusively by the authenticated server proxy (/api/gemini).
 * Always marks returned values with `isEstimate: true` for user review & confirmation.
 */
export async function estimateMealMacros(foodName: string): Promise<EstimatedMealMacros> {
  const defaultFallback: EstimatedMealMacros = getOfflineEstimatedMacros(foodName);

  if (!foodName.trim()) {
    return defaultFallback;
  }

  const baseUrl = getServerApiBaseUrl();
  if (!baseUrl || !isSupabaseConfigured()) {
    return {
      ...defaultFallback,
      highlight: 'Offline estimate (server AI not configured) — review before saving',
      serverUnavailable: true,
    };
  }

  try {
    const { response: res, missingToken } = await fetchGeminiProxy(baseUrl, {
      action: 'estimate-meal',
      foodName: foodName.trim(),
    });

    if (missingToken || !res) {
      return {
        ...defaultFallback,
        highlight: 'Sign in session missing — review values manually',
        serverUnavailable: true,
      };
    }

    if (res.status === 429) {
      return {
        ...defaultFallback,
        highlight: 'Daily AI quota reached — enter or review values manually',
        quotaExhausted: true,
      };
    }

    if (res.ok) {
      const data = await res.json();
      if (data?.estimate) {
        return {
          ...defaultFallback,
          ...data.estimate,
          isEstimate: true,
        };
      }
    }

    return {
      ...defaultFallback,
      highlight: 'Server AI unavailable — review estimated values before saving',
      serverUnavailable: true,
    };
  } catch {
    return {
      ...defaultFallback,
      highlight: 'Server AI unreachable — review estimated values before saving',
      serverUnavailable: true,
    };
  }
}

export async function classifyArchetypeViaServer(diagnostic: Record<string, unknown>): Promise<any | null> {
  const baseUrl = getServerApiBaseUrl();
  if (!baseUrl || !isSupabaseConfigured()) return null;
  try {
    const { response: res, missingToken } = await fetchGeminiProxy(baseUrl, {
      action: 'classify-archetype',
      diagnostic,
    });
    if (missingToken || !res || !res.ok) return null;
    const data = await res.json();
    return data?.classification || null;
  } catch {
    return null;
  }
}

/**
 * Offline clinical macro heuristics for common foods
 */
function getOfflineEstimatedMacros(foodName: string): EstimatedMealMacros {
  const query = foodName.toLowerCase();

  if (query.includes('spring roll')) {
    return { calories: 154, protein: 4.5, carbs: 18, fat: 7, baseQuantity: 1, unitLabel: 'roll', servingSize: '1 roll', category: 'High Protein', highlight: 'Estimated per 1 roll', isEstimate: true };
  }
  if (query.includes('chicken') || query.includes('poultry')) {
    return { calories: 247, protein: 46, carbs: 0, fat: 5, baseQuantity: 150, unitLabel: 'g', servingSize: '150g', category: 'High Protein', highlight: 'High Skeletal Leucine', isEstimate: true };
  }
  if (query.includes('egg') || query.includes('omelet') || query.includes('omelette')) {
    return { calories: 78, protein: 6.5, carbs: 0.5, fat: 5.5, baseQuantity: 1, unitLabel: 'egg', servingSize: '1 large egg', category: 'High Protein', highlight: 'Choline & Vitamin D3', isEstimate: true };
  }
  if (query.includes('yogurt') || query.includes('curd') || query.includes('dahi')) {
    return { calories: 140, protein: 20, carbs: 9, fat: 1, baseQuantity: 200, unitLabel: 'g', servingSize: '200g', category: 'High Protein', highlight: '250mg Bone Calcium', isEstimate: true };
  }
  if (query.includes('paneer') || query.includes('cottage cheese')) {
    return { calories: 260, protein: 20, carbs: 4, fat: 18, baseQuantity: 150, unitLabel: 'g', servingSize: '150g', category: 'Bedtime Anabolic', highlight: 'Slow Micellar Casein', isEstimate: true };
  }
  if (query.includes('dal') || query.includes('lentil') || query.includes('beans')) {
    return { calories: 220, protein: 14, carbs: 35, fat: 3, baseQuantity: 1, unitLabel: 'bowl', servingSize: '1 bowl', category: 'High Protein', highlight: 'Plant Amino Acids & Iron', isEstimate: true };
  }
  if (query.includes('roti') || query.includes('chapati')) {
    return { calories: 110, protein: 3.5, carbs: 21, fat: 1.5, baseQuantity: 1, unitLabel: 'piece', servingSize: '1 piece', category: 'Growth Micronutrients', highlight: 'Complex Carbohydrates', isEstimate: true };
  }
  if (query.includes('rice') || query.includes('biryani') || query.includes('pulao')) {
    return { calories: 130, protein: 2.7, carbs: 28, fat: 0.3, baseQuantity: 100, unitLabel: 'g', servingSize: '100g', category: 'Growth Micronutrients', highlight: 'Glycogen Replenishment', isEstimate: true };
  }
  if (query.includes('banana')) {
    return { calories: 105, protein: 1.3, carbs: 27, fat: 0.4, baseQuantity: 1, unitLabel: 'banana', servingSize: '1 medium banana', category: 'Growth Micronutrients', highlight: 'Potassium & Energy', isEstimate: true };
  }
  if (query.includes('milk')) {
    return { calories: 152, protein: 8, carbs: 12, fat: 8, baseQuantity: 250, unitLabel: 'ml', servingSize: '250ml', category: 'Bone Mineralization', highlight: 'Calcium & IGF-1 Catalyst', isEstimate: true };
  }

  return {
    calories: 200,
    protein: 10,
    carbs: 22,
    fat: 7,
    baseQuantity: 1,
    unitLabel: 'serving',
    servingSize: '1 serving',
    category: 'High Protein',
    highlight: 'Estimated nutrition profile',
    isEstimate: true,
  };
}

