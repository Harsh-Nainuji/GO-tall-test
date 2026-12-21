import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { checkRateLimit } from '@/lib/rate-limit'
import { verifyServerRequest } from '@/lib/security-auth'

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || ''
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite'

const GEMINI_SYSTEM_INSTRUCTION = `You are the Tallgrame Clinical Growth Advisor. You provide honest, peer-reviewed pediatric growth and spinal biomechanics guidance.
Guardrails:
1. Never promise impossible height gains beyond epiphyseal biology.
2. Ground all genetic baseline projections in the Tanner-Whitehouse III equation: (Father + Mother ± 13 cm) / 2.
3. Attribute diurnal height changes (1.0–2.5 cm) strictly to intervertebral disc decompression.
4. Always cite relevant peer-reviewed literature (Tanner, Takahashi, AAP, Nature Genetics, JBMR).
5. Conclude with a brief reminder that this is educational guidance, not medical diagnosis.`

function getCorsHeaders(request: Request): Record<string, string> {
  const origin = (request.headers.get('origin') || '').trim()
  const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
  const devOrigins =
    process.env.NODE_ENV !== 'production'
      ? ['http://localhost:8081', 'http://localhost:19006', 'http://127.0.0.1:8081']
      : []
  const allowed = new Set([...devOrigins, ...configuredOrigins])

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  }
  if (origin && allowed.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
  }
  return headers
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) })
}

function getServiceSupabase() {
  const url =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'https://xoxhmugmtzscmjlbpfuj.supabase.co'
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  return createClient(url, key, { auth: { persistSession: false } })
}

export async function POST(request: Request) {
  const corsHeaders = getCorsHeaders(request)
  const jsonWithCors = (body: any, init?: ResponseInit) =>
    NextResponse.json(body, {
      ...init,
      headers: { ...corsHeaders, ...(init?.headers || {}) },
    })

  try {
    // 1. Require valid authenticated user session (prevents unauthenticated API & quota bypass)
    const auth = await verifyServerRequest(request)
    if (!auth.authenticated || (!auth.userId && !auth.isAdmin)) {
      return jsonWithCors(
        { error: auth.error || 'Unauthorized: Valid session token required' },
        { status: 401 }
      )
    }

    // 2. IP rate limiting (max 15 queries per minute per user/IP)
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
      request.headers.get('x-real-ip') ||
      auth.userId ||
      'anonymous-ip'

    const rateCheck = checkRateLimit(`gemini:${ip}`, { limit: 15, windowMs: 60 * 1000 })
    if (!rateCheck.allowed) {
      return jsonWithCors(
        { error: 'Too many requests this minute. Please wait 60 seconds.' },
        { status: 429 }
      )
    }

    // 3. Validate input payload
    const body = await request.json().catch(() => ({}))
    const action =
      body.action === 'estimate-meal'
        ? 'estimate-meal'
        : body.action === 'classify-archetype'
          ? 'classify-archetype'
          : 'chat'
    const rawQuery =
      action === 'estimate-meal'
        ? body.foodName
        : action === 'classify-archetype'
          ? JSON.stringify(body.diagnostic || {})
          : body.query
    const userProfile = body.userProfile

    if (!rawQuery || typeof rawQuery !== 'string' || rawQuery.trim().length === 0) {
      return jsonWithCors({ error: 'Query text is required' }, { status: 400 })
    }

    const sanitizedQuery = rawQuery.trim().slice(0, 600)

    if (!GEMINI_API_KEY || GEMINI_API_KEY.includes('your-gemini-api')) {
      return jsonWithCors(
        { error: 'Gemini API is not configured on the server' },
        { status: 503 }
      )
    }

    // 4. Preflight check database-backed plan quota BEFORE calling Gemini (does not consume on failure)
    const supabase = getServiceSupabase()
    if (auth.userId) {
      const { data: preflightData, error: preflightErr } = await supabase.rpc('check_user_ai_quota', {
        p_user_id: auth.userId,
      })

      if (preflightErr || !preflightData) {
        return jsonWithCors(
          { error: 'Unable to verify AI quota at this time. Please try again.' },
          { status: 503 }
        )
      }

      if (preflightData.allowed === false) {
        return jsonWithCors(
          {
            error: 'Daily AI quota reached for your subscription plan.',
            quota: preflightData,
          },
          { status: 429 }
        )
      }
    }

    // 5. Build prompt based on action
    const diagnostic = body.diagnostic || {}
    const payload =
      action === 'estimate-meal'
        ? {
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `You are a clinical sports nutritionist. Estimate realistic nutrition for: "${sanitizedQuery}".
Return ONLY a valid JSON object (no markdown, no backticks):
{
  "calories": <integer kcal>,
  "protein": <number grams>,
  "carbs": <number grams>,
  "fat": <number grams>,
  "baseQuantity": <number, e.g. 1 or 100 or 250>,
  "unitLabel": <short unit e.g. "roll", "piece", "bowl", "g", "ml", "serving">,
  "servingSize": <human string e.g. "1 roll", "100g", "1 bowl">,
  "category": <one of "High Protein", "Bone Mineralization", "Bedtime Anabolic", "Growth Micronutrients">,
  "highlight": <brief 3-6 word nutrition note>
}`,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 220,
            },
          }
        : action === 'classify-archetype'
          ? {
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Patient Diagnostic:
Age: ${Number(diagnostic.age) || 16}, Gender: ${String(diagnostic.gender || 'male').slice(0, 12)}, Sitting: ${String(diagnostic.sittingHours || '6-8 hours/day').slice(0, 40)}, Concern: ${String(diagnostic.postureConcern || 'Forward head & rounded shoulders').slice(0, 80)}, Spinal Fatigue: ${String(diagnostic.spinalFatigue || 'Moderate midday spinal compression').slice(0, 80)}.

Classify into exactly 1 Archetype:
- KYPHOSIS_THORACIC (Thoracic kyphosis, forward head, rounded shoulders)
- LUMBAR_PELVIC_COMPRESSION (Anterior pelvic tilt, tight hip flexors, lumbar compression)
- AXIAL_DISC_COMPRESSION (High sedentary compression, intervertebral fluid loss)
- GROWTH_PLATE_KINETIC (General vertical elongation & epiphyseal stimulation)

Return ONLY valid JSON (no markdown, no backticks):
{"archetype":"KYPHOSIS_THORACIC|LUMBAR_PELVIC_COMPRESSION|AXIAL_DISC_COMPRESSION|GROWTH_PLATE_KINETIC","archetypeName":"Display Name","intensity":"Beginner|Intermediate|Advanced","focus":"Specific biomechanical focus","rationale":"1-sentence clinical explanation"}`,
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 160,
              },
            }
          : {
            systemInstruction: {
              parts: [{ text: GEMINI_SYSTEM_INSTRUCTION }],
            },
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `${
                      userProfile
                        ? `User context: Age ${Number(userProfile.age) || 17}, Biological Sex: ${String(
                            userProfile.gender || 'Male'
                          ).slice(0, 10)}, Current Height: ${
                            Number(userProfile.currentHeight) || 172.4
                          } cm.\n\n`
                        : ''
                    }User Question: ${sanitizedQuery}`,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 300,
            },
          }

    const candidateModels = Array.from(
      new Set([GEMINI_MODEL, 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-1.5-flash'])
    )

    for (const model of candidateModels) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })

        if (res.ok) {
          const data = await res.json()
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
          if (text) {
            let parsedResponse: any = null
            if (action === 'estimate-meal') {
              const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim()
              const parsed = JSON.parse(cleaned)
              parsedResponse = {
                estimate: {
                  calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
                  protein: Math.max(0, Math.round((Number(parsed.protein) || 0) * 10) / 10),
                  carbs: Math.max(0, Math.round((Number(parsed.carbs) || 0) * 10) / 10),
                  fat: Math.max(0, Math.round((Number(parsed.fat) || 0) * 10) / 10),
                  baseQuantity: Math.max(0.1, Number(parsed.baseQuantity) || 1),
                  unitLabel: String(parsed.unitLabel || 'serving').slice(0, 24),
                  servingSize: String(parsed.servingSize || '1 serving').slice(0, 48),
                  category: String(parsed.category || 'High Protein'),
                  highlight: String(parsed.highlight || 'Estimated nutrition profile'),
                  isEstimate: true,
                },
              }
            } else if (action === 'classify-archetype') {
              const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim()
              const parsed = JSON.parse(cleaned)
              parsedResponse = { classification: parsed }
            } else {
              parsedResponse = {
                text,
                citation: `Ref: Gemini (${model}) • Tanner-Whitehouse III & AAP Guidelines`,
              }
            }

            // 6. Atomically consume 1 quota unit ONLY after Gemini succeeds
            let quotaInfo: any = null
            if (auth.userId) {
              const { data: quotaData, error: quotaErr } = await supabase.rpc('consume_user_ai_quota', {
                p_user_id: auth.userId,
              })
              if (quotaErr || !quotaData) {
                return jsonWithCors(
                  { error: 'Unable to record AI quota usage.' },
                  { status: 503 }
                )
              }
              quotaInfo = quotaData
              if (quotaData.success === false) {
                return jsonWithCors(
                  {
                    error: quotaData.error || 'Daily AI quota reached for your subscription plan.',
                    quota: quotaData,
                  },
                  { status: 429 }
                )
              }
            }

            return jsonWithCors({
              ...parsedResponse,
              quota: quotaInfo,
            })
          }
        }
      } catch {
        // Continue fallback
      }
    }

    return jsonWithCors(
      { error: 'AI service temporarily unavailable. Please try again shortly.' },
      { status: 502 }
    )
  } catch (err: any) {
    console.error('[API /api/gemini] Unexpected error:', err)
    return jsonWithCors(
      { error: 'Internal server error processing AI query' },
      { status: 500 }
    )
  }
}
